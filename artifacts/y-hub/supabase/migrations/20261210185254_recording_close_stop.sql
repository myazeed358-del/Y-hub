BEGIN;
ALTER TABLE yhub_live_private.recording_jobs ADD COLUMN closure_stop_claimed boolean NOT NULL DEFAULT false;
CREATE FUNCTION public.claim_closed_recording_stop(p_id uuid,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j yhub_live_private.recording_jobs%ROWTYPE;l public.academic_lectures%ROWTYPE;t uuid;is_closed boolean;
BEGIN
 -- Same lecture-before-job lock order as command reservations.
 SELECT a.* INTO l FROM public.academic_lectures a JOIN yhub_live_private.recording_jobs r ON r.lecture_id=a.id WHERE r.id=p_id FOR SHARE OF a;
 is_closed:=NOT FOUND;
 IF NOT is_closed THEN
  is_closed:=l.cancelled OR l.ends_at<=clock_timestamp() OR EXISTS(SELECT 1 FROM yhub_live_private.room_lifecycle WHERE lecture_id=l.id AND closed_at IS NOT NULL);
 END IF;
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 IF p_revision IS NULL OR j.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed' USING ERRCODE='PT409'; END IF;
 IF NOT is_closed OR j.closure_stop_claimed OR j.state<>'submitted' OR j.provider_id IS NULL OR j.provider_state NOT IN ('starting','active') THEN RETURN NULL; END IF;
 t:=gen_random_uuid();
 UPDATE yhub_live_private.recording_jobs SET closure_stop_claimed=true,state='stop_dispatched',dispatch_token=t,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_closure_stop_dispatched',j.state,'stop_dispatched');
 RETURN jsonb_build_object('id',j.id,'lecture',j.lecture_id,'provider_id',j.provider_id,'token',t);
END;
$$;
REVOKE ALL ON FUNCTION public.claim_closed_recording_stop(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.claim_closed_recording_stop(uuid,integer) TO service_role;
COMMIT;
