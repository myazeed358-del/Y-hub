BEGIN;
CREATE TABLE yhub_live_private.recording_scheduler(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),cursor_id uuid,pending_cursor uuid,
 token uuid,lease_until timestamptz,next_run_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO yhub_live_private.recording_scheduler(singleton) VALUES(true);
ALTER TABLE yhub_live_private.recording_scheduler ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recording_scheduler FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recording_scheduler FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.claim_recording_reconciliation_batch() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s yhub_live_private.recording_scheduler%ROWTYPE;ids jsonb;t uuid;
BEGIN
 SELECT * INTO STRICT s FROM yhub_live_private.recording_scheduler WHERE singleton FOR UPDATE;
 IF s.next_run_at>clock_timestamp() OR (s.token IS NOT NULL AND s.lease_until>clock_timestamp()) THEN RETURN NULL; END IF;
 ids:=public.recording_reconciliation_candidates(s.cursor_id,5);t:=gen_random_uuid();
 UPDATE yhub_live_private.recording_scheduler SET token=t,lease_until=clock_timestamp()+interval '5 minutes',pending_cursor=CASE WHEN jsonb_array_length(ids)=5 THEN (ids->>4)::uuid ELSE NULL END WHERE singleton;
 RETURN jsonb_build_object('token',t,'after',s.cursor_id,'ids',ids);
END;
$$;
CREATE FUNCTION public.finish_recording_reconciliation_batch(p_token uuid,p_failed boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s yhub_live_private.recording_scheduler%ROWTYPE;
BEGIN
 SELECT * INTO STRICT s FROM yhub_live_private.recording_scheduler WHERE singleton FOR UPDATE;
 IF p_token IS NULL OR s.token IS DISTINCT FROM p_token OR s.lease_until<=clock_timestamp() THEN RAISE EXCEPTION 'Stale scheduler receipt' USING ERRCODE='PT409'; END IF;
 IF p_failed IS NULL THEN RAISE EXCEPTION 'Outcome required' USING ERRCODE='22023'; END IF;
 UPDATE yhub_live_private.recording_scheduler SET cursor_id=s.pending_cursor,pending_cursor=NULL,token=NULL,lease_until=NULL,
 next_run_at=clock_timestamp()+CASE WHEN p_failed THEN interval '60 seconds' WHEN s.pending_cursor IS NULL THEN interval '30 seconds' ELSE interval '1 second' END WHERE singleton;
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_recording_reconciliation_batch(),public.finish_recording_reconciliation_batch(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.claim_recording_reconciliation_batch(),public.finish_recording_reconciliation_batch(uuid,boolean) TO service_role;
COMMIT;
