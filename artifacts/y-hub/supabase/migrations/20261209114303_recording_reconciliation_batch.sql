BEGIN;
-- Bounded keyset scan; no command claims, leases, timeout release or provider mutation.
CREATE FUNCTION public.recording_reconciliation_candidates(p_after uuid DEFAULT NULL,p_limit integer DEFAULT 5) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF p_limit IS NULL OR p_limit<1 OR p_limit>5 THEN RAISE EXCEPTION 'Batch size must be between 1 and 5' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(x.id ORDER BY x.id),'[]'::jsonb) INTO result FROM (
  SELECT id FROM yhub_live_private.recording_jobs
  WHERE state IN ('start_dispatched','stop_dispatched','uncertain','submitted') AND (p_after IS NULL OR id>p_after)
  ORDER BY id LIMIT p_limit
 ) x;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.recording_reconciliation_candidates(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.recording_reconciliation_candidates(uuid,integer) TO service_role;
COMMIT;
