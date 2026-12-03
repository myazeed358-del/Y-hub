-- Decision60: logical trash, immediate access revocation and bounded restoration.
-- No media deletion or production cleanup worker is enabled.
BEGIN;
ALTER TABLE yhub_live_private.recordings ADD COLUMN deleted_at timestamptz;
CREATE OR REPLACE FUNCTION yhub_live_private.recording_allowed(p_recording uuid,p_user uuid,p_download boolean) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id
 WHERE r.id=p_recording AND r.deleted_at IS NULL AND r.state='ready' AND r.expires_at>statement_timestamp() AND p_download IS NOT NULL
 AND (NOT p_download OR r.download_enabled) AND (yhub_live_private.recording_manager(l.course_id,p_user)
 OR (r.view_enabled AND EXISTS(SELECT 1 FROM public.users u JOIN public.course_enrollments e ON e.student_id=u.id
 WHERE u.id=p_user AND u.role='student' AND e.course_id=l.course_id AND e.status='active'))))
$$;
CREATE OR REPLACE FUNCTION public.set_lecture_recording_policy(p_id uuid,p_view boolean,p_download boolean,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;v_r yhub_live_private.recordings%ROWTYPE;
BEGIN
 SELECT l.course_id INTO v_course FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id WHERE r.id=p_id;
 PERFORM yhub_attendance_private.lock_manager(v_course);
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 IF p_view IS NULL OR p_download IS NULL OR p_revision IS NULL OR (p_download AND NOT p_view) THEN RAISE EXCEPTION 'Invalid recording policy' USING ERRCODE='22023'; END IF;
 IF v_r.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed; reload' USING ERRCODE='PT409'; END IF;
 IF v_r.deleted_at IS NOT NULL OR v_r.state<>'ready' OR v_r.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Recording unavailable' USING ERRCODE='PT409'; END IF;
 IF (v_r.view_enabled,v_r.download_enabled) IS DISTINCT FROM (p_view,p_download) THEN
  UPDATE yhub_live_private.recordings SET view_enabled=p_view,download_enabled=p_download,revision=revision+1 WHERE id=p_id;
  PERFORM yhub_live_private.audit_recording(p_id,auth.uid(),'recording_access_changed',jsonb_build_object('view_enabled',v_r.view_enabled,'download_enabled',v_r.download_enabled),jsonb_build_object('view_enabled',p_view,'download_enabled',p_download));
 END IF;
 SELECT * INTO v_r FROM yhub_live_private.recordings WHERE id=p_id;
 RETURN jsonb_build_object('id',p_id,'revision',v_r.revision,'view_enabled',v_r.view_enabled,'download_enabled',v_r.download_enabled);
END;
$$;
CREATE OR REPLACE FUNCTION public.finish_lecture_recording(p_id uuid,p_state text,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_r yhub_live_private.recordings%ROWTYPE;
BEGIN
 IF p_state IS NULL OR p_state NOT IN ('ready','failed') OR p_revision IS NULL THEN RAISE EXCEPTION 'Invalid recording result' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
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
CREATE FUNCTION public.set_lecture_recording_trash(p_id uuid,p_deleted boolean,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;v_r yhub_live_private.recordings%ROWTYPE;v_now timestamptz;v_deleted timestamptz;
BEGIN
 SELECT l.course_id INTO v_course FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id WHERE r.id=p_id;
 PERFORM yhub_attendance_private.lock_manager(v_course);
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 v_now:=clock_timestamp();
 IF p_deleted IS NULL OR p_revision IS NULL THEN RAISE EXCEPTION 'Invalid trash request' USING ERRCODE='22023'; END IF;
 IF v_r.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed; reload' USING ERRCODE='PT409'; END IF;
 IF NOT p_deleted AND v_r.deleted_at IS NOT NULL AND least(v_r.expires_at,v_r.deleted_at+interval '168 hours')<=v_now THEN
  RAISE EXCEPTION 'Restoration expired' USING ERRCODE='PT409';
 END IF;
 -- Same-state requests never renew a deletion deadline or change the revision.
 IF p_deleted<>(v_r.deleted_at IS NOT NULL) THEN
  v_deleted:=CASE WHEN p_deleted THEN v_now ELSE NULL END;
  UPDATE yhub_live_private.recordings SET deleted_at=v_deleted,view_enabled=false,download_enabled=false,revision=revision+1 WHERE id=p_id;
  PERFORM yhub_live_private.audit_recording(p_id,auth.uid(),CASE WHEN p_deleted THEN 'recording_trashed' ELSE 'recording_restored' END,
   jsonb_build_object('deleted_at',v_r.deleted_at,'view_enabled',v_r.view_enabled,'download_enabled',v_r.download_enabled),
   jsonb_build_object('deleted_at',v_deleted,'view_enabled',false,'download_enabled',false));
 END IF;
 SELECT * INTO v_r FROM yhub_live_private.recordings WHERE id=p_id;
 RETURN jsonb_build_object('id',p_id,'revision',v_r.revision,'deleted_at',v_r.deleted_at);
END;
$$;
REVOKE ALL ON FUNCTION public.set_lecture_recording_trash(uuid,boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_lecture_recording_trash(uuid,boolean,integer) TO authenticated;
COMMIT;
