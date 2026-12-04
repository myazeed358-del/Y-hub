-- Decision61: bounded, leased retry coordination; no provider or scheduler enabled.
BEGIN;
ALTER TABLE yhub_live_private.recordings
 ADD COLUMN retry_recoverable boolean,
 ADD COLUMN retry_attempts integer NOT NULL DEFAULT 0 CHECK(retry_attempts BETWEEN 0 AND 3),
 ADD COLUMN retry_after timestamptz,
 ADD COLUMN retry_token uuid,
 ADD COLUMN retry_lease_until timestamptz;
CREATE INDEX recordings_retry_due ON yhub_live_private.recordings(retry_after,id)
 WHERE retry_after IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX recordings_retry_lease ON yhub_live_private.recordings(retry_lease_until,id)
 WHERE retry_lease_until IS NOT NULL AND deleted_at IS NULL;
-- Trusted source verification is required; a browser cannot assert recoverability.
CREATE FUNCTION public.verify_recording_retry(p_id uuid,p_revision integer,p_recoverable boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r yhub_live_private.recordings%ROWTYPE;
BEGIN
 SELECT * INTO STRICT r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 IF p_recoverable IS NULL OR p_revision IS NULL THEN RAISE EXCEPTION 'Invalid verification' USING ERRCODE='22023'; END IF;
 IF r.revision<>p_revision OR r.state<>'failed' OR r.retry_recoverable IS NOT NULL OR r.deleted_at IS NOT NULL OR r.expires_at<=clock_timestamp() THEN
  RAISE EXCEPTION 'Recording changed or unavailable' USING ERRCODE='PT409'; END IF;
 UPDATE yhub_live_private.recordings SET retry_recoverable=p_recoverable,retry_after=CASE WHEN p_recoverable THEN clock_timestamp()+interval '1 minute' END,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_recording(p_id,NULL,'recording_recovery_verified','{}',jsonb_build_object('recoverable',p_recoverable));
END;
$$;
CREATE FUNCTION public.claim_recording_retries(p_limit integer DEFAULT 10) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r yhub_live_private.recordings%ROWTYPE;t uuid;result jsonb:='[]';n timestamptz:=clock_timestamp();
BEGIN
 IF p_limit IS NULL OR p_limit<1 OR p_limit>20 THEN RAISE EXCEPTION 'Invalid retry batch' USING ERRCODE='22023'; END IF;
 FOR r IN SELECT x.* FROM yhub_live_private.recordings x
 WHERE x.deleted_at IS NULL AND x.expires_at>n AND x.retry_recoverable=true
 AND EXISTS(SELECT 1 FROM public.academic_lectures l JOIN public.courses c ON c.id=l.course_id WHERE l.id=x.lecture_id)
 AND ((x.state='failed' AND x.retry_after<=n) OR (x.state='processing' AND x.retry_lease_until<=n))
 ORDER BY coalesce(x.retry_after,x.retry_lease_until),x.id LIMIT p_limit FOR UPDATE OF x SKIP LOCKED LOOP
  IF r.retry_attempts>=3 THEN
   UPDATE yhub_live_private.recordings SET state='failed',retry_after=NULL,retry_token=NULL,retry_lease_until=NULL,revision=revision+1 WHERE id=r.id;
   PERFORM yhub_live_private.audit_recording(r.id,NULL,'recording_retry_exhausted','{}',jsonb_build_object('attempts',3));
   CONTINUE;
  END IF;
  t:=gen_random_uuid();
  UPDATE yhub_live_private.recordings SET state='processing',retry_attempts=retry_attempts+1,retry_token=t,retry_lease_until=n+interval '10 minutes',retry_after=NULL,revision=revision+1 WHERE id=r.id;
  PERFORM yhub_live_private.audit_recording(r.id,NULL,'recording_retry_claimed','{}',jsonb_build_object('attempt',r.retry_attempts+1));
  result:=result||jsonb_build_array(jsonb_build_object('id',r.id,'token',t,'revision',r.revision+1,'attempt',r.retry_attempts+1,'lease_until',n+interval '10 minutes'));
 END LOOP;
 RETURN result;
END;
$$;
CREATE FUNCTION public.complete_recording_retry(p_id uuid,p_token uuid,p_revision integer,p_ready boolean,p_recoverable boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r yhub_live_private.recordings%ROWTYPE;n timestamptz;
BEGIN
 SELECT * INTO STRICT r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;n:=clock_timestamp();
 IF p_token IS NULL OR p_revision IS NULL OR p_ready IS NULL OR p_recoverable IS NULL THEN RAISE EXCEPTION 'Invalid retry result' USING ERRCODE='22023'; END IF;
 IF r.retry_token IS DISTINCT FROM p_token OR r.revision<>p_revision OR r.state<>'processing' OR r.retry_lease_until IS NULL OR r.retry_lease_until<=n OR r.deleted_at IS NOT NULL OR r.expires_at<=n
 OR NOT EXISTS(SELECT 1 FROM public.academic_lectures l JOIN public.courses c ON c.id=l.course_id WHERE l.id=r.lecture_id) THEN
  RAISE EXCEPTION 'Retry receipt expired or superseded' USING ERRCODE='PT409'; END IF;
 UPDATE yhub_live_private.recordings SET state=CASE WHEN p_ready THEN 'ready' ELSE 'failed' END,
 retry_recoverable=p_recoverable,retry_token=NULL,retry_lease_until=NULL,
 retry_after=CASE WHEN NOT p_ready AND p_recoverable AND r.retry_attempts<3 THEN n+CASE WHEN r.retry_attempts=1 THEN interval '5 minutes' ELSE interval '15 minutes' END END,
 revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_recording(p_id,NULL,'recording_retry_completed','{}',jsonb_build_object('ready',p_ready,'recoverable',p_recoverable,'attempt',r.retry_attempts));
END;
$$;
REVOKE ALL ON FUNCTION public.verify_recording_retry(uuid,integer,boolean),public.claim_recording_retries(integer),public.complete_recording_retry(uuid,uuid,integer,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.verify_recording_retry(uuid,integer,boolean),public.claim_recording_retries(integer),public.complete_recording_retry(uuid,uuid,integer,boolean,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.finish_lecture_recording(p_id uuid,p_state text,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_r yhub_live_private.recordings%ROWTYPE;
BEGIN
 IF p_state IS NULL OR p_state NOT IN ('ready','failed') OR p_revision IS NULL THEN RAISE EXCEPTION 'Invalid recording result' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 IF v_r.retry_recoverable IS NOT NULL THEN RAISE EXCEPTION 'Retry receipt required' USING ERRCODE='PT409'; END IF;
 IF v_r.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Recording in trash' USING ERRCODE='PT409'; END IF;
 IF v_r.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed' USING ERRCODE='PT409'; END IF;
 IF v_r.state=p_state THEN RETURN jsonb_build_object('id',v_r.id,'state',v_r.state,'revision',v_r.revision); END IF;
 IF v_r.state<>'processing' THEN RAISE EXCEPTION 'Recording already finalized' USING ERRCODE='PT409'; END IF;
 UPDATE yhub_live_private.recordings SET state=p_state,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_recording(p_id,NULL,'recording_state_changed',jsonb_build_object('state',v_r.state),jsonb_build_object('state',p_state));
 RETURN jsonb_build_object('id',p_id,'state',p_state,'revision',v_r.revision+1);
END;
$$;
CREATE OR REPLACE FUNCTION public.list_lecture_recordings(p_course uuid,p_before_time timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL,p_limit integer DEFAULT 26) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_manager boolean;v_rows jsonb;
BEGIN
 v_manager:=yhub_live_private.recording_manager(p_course,auth.uid());
 IF NOT v_manager AND NOT yhub_attendance_private.enrolled(p_course) THEN RAISE EXCEPTION 'Recording access denied' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit<1 OR p_limit>26 OR ((p_before_time IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Invalid recording page' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id DESC),'[]') INTO v_rows FROM (
  SELECT r.id,r.lecture_id,l.title AS lecture_title,r.state,r.view_enabled,r.download_enabled,r.revision,r.created_at,r.expires_at,
   r.retry_attempts,r.retry_after,(r.state='failed' AND (coalesce(r.retry_recoverable=false,false) OR r.retry_attempts>=3)) AS retry_needs_attention,
   r.expires_at<=statement_timestamp() AS expired,r.deleted_at,
   CASE WHEN r.deleted_at IS NOT NULL THEN least(r.expires_at,r.deleted_at+interval '168 hours') END AS restore_until,
   (r.deleted_at IS NOT NULL AND least(r.expires_at,r.deleted_at+interval '168 hours')>statement_timestamp()) AS can_restore
  FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id
  WHERE l.course_id=p_course AND (v_manager OR yhub_live_private.recording_allowed(r.id,auth.uid(),false))
  AND (p_before_time IS NULL OR (r.created_at,r.id)<(p_before_time,p_before_id))
  ORDER BY r.created_at DESC,r.id DESC LIMIT p_limit
 ) page;
 RETURN jsonb_build_object('can_manage',v_manager,'recordings',v_rows);
END;
$$;
COMMIT;
