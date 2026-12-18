BEGIN;
-- Read only. Missing/stale/ineligible evidence returns NULL, never a guessed source.
CREATE FUNCTION public.recording_output_evidence(p_id uuid,p_revision integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'job_id',o.job_id,'revision',o.job_revision,'provider_id',o.provider_id,
  'object_key',o.object_key,'bytes',o.bytes::text,'duration_ns',o.duration_ns::text,
  'etag',o.etag,'prefix_sha256',o.prefix_sha256)
 FROM yhub_live_private.recording_output_observations o
 JOIN yhub_live_private.recording_jobs j ON j.id=o.job_id
 WHERE j.id=p_id AND j.revision=p_revision AND o.job_revision=j.revision
 AND j.state='finished' AND j.provider_state='complete' AND j.provider_id=o.provider_id
$$;
REVOKE ALL ON FUNCTION public.recording_output_evidence(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.recording_output_evidence(uuid,integer) TO service_role;
COMMIT;
