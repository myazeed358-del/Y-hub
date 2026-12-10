-- Durable command reservation, not a media file/catalog entry or deployed worker.
BEGIN;
CREATE TABLE yhub_live_private.recording_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),lecture_id uuid NOT NULL,request_id uuid NOT NULL UNIQUE,
 requested_by uuid NOT NULL,state text NOT NULL CHECK(state IN ('start_queued','start_dispatched','submitted','stop_queued','stop_dispatched','uncertain','finished','cancelled')),
 provider_id text UNIQUE,provider_state text,dispatch_token uuid,revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(provider_id IS NULL OR provider_id ~ '^EG_[A-Za-z0-9_-]{1,128}$')
);
CREATE UNIQUE INDEX recording_jobs_one_open ON yhub_live_private.recording_jobs(lecture_id) WHERE state NOT IN ('finished','cancelled');
CREATE INDEX recording_jobs_latest ON yhub_live_private.recording_jobs(lecture_id,created_at DESC,id DESC);
ALTER TABLE yhub_live_private.recording_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recording_jobs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recording_jobs FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION yhub_live_private.job_receipt(j yhub_live_private.recording_jobs) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',j.id,'lecture',j.lecture_id,'state',j.state,'provider_state',j.provider_state,'revision',j.revision)
$$;
CREATE FUNCTION yhub_live_private.audit_job(p_id uuid,p_actor uuid,p_action text,p_old text,p_new text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_role text:='system';v_name text:='';v_event uuid;v_lecture uuid;
BEGIN
 IF p_actor IS NOT NULL THEN SELECT role,left(full_name,150) INTO v_role,v_name FROM public.users WHERE id=p_actor; END IF;
 SELECT lecture_id INTO STRICT v_lecture FROM yhub_live_private.recording_jobs WHERE id=p_id;
 INSERT INTO public.audit_events(actor_id,actor_role,actor_name,operation,actions,entity_type,entity_id,sensitivity,super_admin_only,old_values,new_values,context,search_document)
 VALUES(p_actor,v_role,coalesce(v_name,''),CASE WHEN p_old IS NULL THEN 'INSERT' ELSE 'UPDATE' END,ARRAY[p_action],'lecture_recording_jobs',p_id,'high',true,jsonb_build_object('state',p_old),jsonb_build_object('state',p_new),jsonb_build_object('lecture_id',v_lecture),to_tsvector('simple',p_action)) RETURNING id INTO v_event;
 PERFORM yhub_audit_private.record_people(v_event,'{}','{}',true);
END;
$$;
CREATE FUNCTION public.request_recording_start(p_lecture uuid,p_request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;j yhub_live_private.recording_jobs%ROWTYPE;
BEGIN
 SELECT course_id INTO v_course FROM public.academic_lectures WHERE id=p_lecture AND delivery_mode='online';
 PERFORM yhub_attendance_private.lock_manager(v_course);
 PERFORM 1 FROM public.academic_lectures WHERE id=p_lecture FOR UPDATE;
 IF p_request IS NULL THEN RAISE EXCEPTION 'Request identity required' USING ERRCODE='22023'; END IF;
 SELECT * INTO j FROM yhub_live_private.recording_jobs WHERE request_id=p_request;
 IF FOUND THEN
  IF j.lecture_id<>p_lecture THEN RAISE EXCEPTION 'Request identity conflict' USING ERRCODE='PT409'; END IF;
  RETURN yhub_live_private.job_receipt(j);
 END IF;
 IF NOT yhub_live_private.allowed(p_lecture,auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.academic_lectures WHERE id=p_lecture AND clock_timestamp() BETWEEN starts_at-interval '15 minutes' AND ends_at) THEN RAISE EXCEPTION 'Lecture unavailable' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM yhub_live_private.recording_jobs WHERE lecture_id=p_lecture AND state NOT IN ('finished','cancelled')) THEN
  RAISE EXCEPTION 'Recording command unresolved' USING ERRCODE='PT409'; END IF;
 INSERT INTO yhub_live_private.recording_jobs(lecture_id,request_id,requested_by,state) VALUES(p_lecture,p_request,auth.uid(),'start_queued') RETURNING * INTO j;
 PERFORM yhub_live_private.audit_job(j.id,auth.uid(),'recording_start_requested',NULL,j.state);
 RETURN yhub_live_private.job_receipt(j);
END;
$$;
CREATE FUNCTION public.request_recording_stop(p_id uuid,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;j yhub_live_private.recording_jobs%ROWTYPE;old_state text;
BEGIN
 SELECT l.course_id INTO v_course FROM yhub_live_private.recording_jobs r JOIN public.academic_lectures l ON l.id=r.lecture_id WHERE r.id=p_id;
 PERFORM yhub_attendance_private.lock_manager(v_course);
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 IF p_revision IS NULL OR j.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed' USING ERRCODE='PT409'; END IF;
 IF j.state IN ('stop_queued','stop_dispatched','finished','cancelled') THEN RETURN yhub_live_private.job_receipt(j); END IF;
 old_state:=j.state;
 IF j.state='start_queued' THEN j.state:='cancelled';
 ELSIF j.provider_id IS NOT NULL AND j.state IN ('submitted','uncertain') THEN j.state:='stop_queued';
 ELSE RAISE EXCEPTION 'Provider outcome must be reconciled first' USING ERRCODE='PT409'; END IF;
 UPDATE yhub_live_private.recording_jobs SET state=j.state,requested_by=auth.uid(),revision=revision+1 WHERE id=p_id RETURNING * INTO j;
 PERFORM yhub_live_private.audit_job(j.id,auth.uid(),'recording_stop_requested',old_state,j.state);
 RETURN yhub_live_private.job_receipt(j);
END;
$$;
-- One-time dispatch receipt. A lost receipt is deliberately NOT reclaimed on timeout.
CREATE FUNCTION public.claim_recording_command(p_id uuid,p_action text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j yhub_live_private.recording_jobs%ROWTYPE;v_course uuid;v_actor uuid;v_lecture uuid;v_valid boolean;v_token uuid;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('start','stop') THEN RAISE EXCEPTION 'Invalid command' USING ERRCODE='22023'; END IF;
 SELECT requested_by,lecture_id INTO v_actor,v_lecture FROM yhub_live_private.recording_jobs WHERE id=p_id;
 SELECT course_id INTO v_course FROM public.academic_lectures WHERE id=v_lecture;
 -- Match manager mutation lock order, then re-read the job after taking its lock.
 PERFORM 1 FROM public.users WHERE id=v_actor FOR SHARE;
 PERFORM 1 FROM public.courses WHERE id=v_course FOR SHARE;
 PERFORM 1 FROM public.academic_lectures WHERE id=v_lecture FOR SHARE;
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 IF j.state<>(p_action||'_queued') THEN RETURN NULL; END IF;
 v_valid:=j.requested_by=v_actor AND yhub_live_private.recording_manager(v_course,v_actor)
  AND (p_action='stop' OR (yhub_live_private.allowed(v_lecture,v_actor) AND EXISTS(SELECT 1 FROM public.academic_lectures WHERE id=v_lecture AND clock_timestamp() BETWEEN starts_at-interval '15 minutes' AND ends_at)));
 IF NOT coalesce(v_valid,false) THEN
  UPDATE yhub_live_private.recording_jobs SET state=CASE WHEN p_action='start' THEN 'cancelled' ELSE 'submitted' END,revision=revision+1 WHERE id=p_id;
  PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_command_denied',j.state,CASE WHEN p_action='start' THEN 'cancelled' ELSE 'submitted' END);
  RETURN NULL;
 END IF;
 v_token:=gen_random_uuid();
 UPDATE yhub_live_private.recording_jobs SET state=p_action||'_dispatched',dispatch_token=v_token,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_command_dispatched',j.state,p_action||'_dispatched');
 RETURN jsonb_build_object('id',j.id,'lecture',j.lecture_id,'action',p_action,'token',v_token,'provider_id',j.provider_id);
END;
$$;
CREATE FUNCTION public.complete_recording_command(p_id uuid,p_token uuid,p_provider_id text,p_provider_state text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j yhub_live_private.recording_jobs%ROWTYPE;v_state text;
BEGIN
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 IF p_token IS NULL OR j.dispatch_token IS DISTINCT FROM p_token OR j.state NOT IN ('start_dispatched','stop_dispatched') THEN RAISE EXCEPTION 'Stale command receipt' USING ERRCODE='PT409'; END IF;
 IF p_provider_state IS NULL OR p_provider_state NOT IN ('unknown','starting','active','ending','complete','failed','aborted','limit_reached') THEN RAISE EXCEPTION 'Invalid provider result' USING ERRCODE='22023'; END IF;
 IF p_provider_state<>'unknown' AND (p_provider_id IS NULL OR p_provider_id !~ '^EG_[A-Za-z0-9_-]{1,128}$' OR (j.provider_id IS NOT NULL AND j.provider_id<>p_provider_id)) THEN RAISE EXCEPTION 'Provider identity conflict' USING ERRCODE='PT409'; END IF;
 v_state:=CASE WHEN p_provider_state='unknown' THEN 'uncertain' WHEN p_provider_state IN ('complete','failed','aborted','limit_reached') THEN 'finished' ELSE 'submitted' END;
 UPDATE yhub_live_private.recording_jobs SET state=v_state,provider_id=CASE WHEN p_provider_state='unknown' THEN provider_id ELSE p_provider_id END,provider_state=p_provider_state,dispatch_token=NULL,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_command_acknowledged',j.state,v_state);
 SELECT * INTO j FROM yhub_live_private.recording_jobs WHERE id=p_id;
 RETURN yhub_live_private.job_receipt(j);
END;
$$;
CREATE FUNCTION public.latest_recording_job(p_lecture uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;j yhub_live_private.recording_jobs%ROWTYPE;
BEGIN
 SELECT course_id INTO v_course FROM public.academic_lectures WHERE id=p_lecture;
 PERFORM yhub_attendance_private.lock_manager(v_course);
 SELECT * INTO j FROM yhub_live_private.recording_jobs WHERE lecture_id=p_lecture ORDER BY created_at DESC,id DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;RETURN yhub_live_private.job_receipt(j);
END;
$$;
REVOKE ALL ON FUNCTION yhub_live_private.job_receipt(yhub_live_private.recording_jobs),yhub_live_private.audit_job(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.request_recording_start(uuid,uuid),public.request_recording_stop(uuid,integer),public.latest_recording_job(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.request_recording_start(uuid,uuid),public.request_recording_stop(uuid,integer),public.latest_recording_job(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.claim_recording_command(uuid,text),public.complete_recording_command(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.claim_recording_command(uuid,text),public.complete_recording_command(uuid,uuid,text,text) TO service_role;
COMMIT;
