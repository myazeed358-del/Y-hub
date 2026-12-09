BEGIN;
-- Trusted worker snapshot, never a browser endpoint. No mutation or timeout reclaim.
CREATE FUNCTION public.recording_reconciliation_snapshot(p_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT yhub_live_private.job_receipt(j)||jsonb_build_object('provider_id',j.provider_id)
 FROM yhub_live_private.recording_jobs j WHERE id=p_id
 AND state IN ('start_dispatched','stop_dispatched','uncertain','submitted')
$$;
CREATE FUNCTION public.reconcile_recording_job(p_id uuid,p_revision integer,p_provider_id text,p_provider_state text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j yhub_live_private.recording_jobs%ROWTYPE;v_state text;
BEGIN
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 IF p_revision IS NULL OR j.revision<>p_revision OR j.state NOT IN ('start_dispatched','stop_dispatched','uncertain','submitted') THEN
  RAISE EXCEPTION 'Stale reconciliation observation' USING ERRCODE='PT409'; END IF;
 IF p_provider_id IS NULL OR p_provider_id !~ '^EG_[A-Za-z0-9_-]{1,128}$' OR (j.provider_id IS NOT NULL AND j.provider_id<>p_provider_id) THEN
  RAISE EXCEPTION 'Provider identity conflict' USING ERRCODE='PT409'; END IF;
 IF p_provider_state IS NULL OR p_provider_state NOT IN ('starting','active','ending','complete','failed','aborted','limit_reached') THEN
  RAISE EXCEPTION 'Verified provider state required' USING ERRCODE='22023'; END IF;
 v_state:=CASE WHEN p_provider_state IN ('complete','failed','aborted','limit_reached') THEN 'finished' ELSE 'submitted' END;
 UPDATE yhub_live_private.recording_jobs SET state=v_state,provider_id=p_provider_id,provider_state=p_provider_state,dispatch_token=NULL,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_job_reconciled',j.state,v_state);
 SELECT * INTO j FROM yhub_live_private.recording_jobs WHERE id=p_id;
 RETURN yhub_live_private.job_receipt(j);
END;
$$;
REVOKE ALL ON FUNCTION public.recording_reconciliation_snapshot(uuid),public.reconcile_recording_job(uuid,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.recording_reconciliation_snapshot(uuid),public.reconcile_recording_job(uuid,integer,text,text) TO service_role;
COMMIT;
