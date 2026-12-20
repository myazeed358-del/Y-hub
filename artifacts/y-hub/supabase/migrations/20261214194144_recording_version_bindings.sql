BEGIN;
-- Trusted worker attestation of a fixed Storage version, not publication authority.
CREATE TABLE yhub_live_private.recording_version_bindings(
 job_id uuid PRIMARY KEY REFERENCES yhub_live_private.recording_media_verifications(job_id),
 job_revision integer NOT NULL CHECK(job_revision>=0),
 source_evidence jsonb NOT NULL CHECK(jsonb_typeof(source_evidence)='object'),
 verification jsonb NOT NULL CHECK(jsonb_typeof(verification)='object'),
 object_id uuid NOT NULL,version_id uuid NOT NULL,
 etag text NOT NULL CHECK(length(etag) BETWEEN 3 AND 514 AND etag ~ '^"[!#-~]+"$'),
 bound_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(object_id,version_id)
);
ALTER TABLE yhub_live_private.recording_version_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recording_version_bindings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recording_version_bindings FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.recording_version_binding(p_id uuid,p_revision integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',v.job_id,'revision',v.job_revision,'bucket','lecture-recordings',
  'object_key','verified/'||v.job_id::text||'/'||(v.verification->>'sha256')||'.mp4',
  'bytes',v.verification->>'bytes','sha256',v.verification->>'sha256',
  'object_id',v.object_id,'version_id',v.version_id,'etag',v.etag)
 FROM yhub_live_private.recording_version_bindings v
 WHERE v.job_id=p_id AND v.job_revision=p_revision
 AND v.source_evidence=public.recording_output_evidence(p_id,p_revision)
 AND v.verification=public.recording_media_verification(p_id,p_revision)
$$;

CREATE FUNCTION public.record_recording_version_binding(p_id uuid,p_revision integer,
 p_evidence jsonb,p_verification jsonb,p_object_id uuid,p_version_id uuid,p_etag text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE evidence jsonb;verified jsonb;b yhub_live_private.recording_version_bindings%ROWTYPE;
BEGIN
 PERFORM 1 FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 PERFORM 1 FROM yhub_live_private.recording_output_observations WHERE job_id=p_id FOR UPDATE;
 PERFORM 1 FROM yhub_live_private.recording_media_verifications WHERE job_id=p_id FOR UPDATE;
 evidence:=public.recording_output_evidence(p_id,p_revision);
 verified:=public.recording_media_verification(p_id,p_revision);
 IF evidence IS NULL OR verified IS NULL OR p_evidence IS DISTINCT FROM evidence
 OR p_verification IS DISTINCT FROM verified THEN
  RAISE EXCEPTION 'Stale or conflicting version evidence' USING ERRCODE='PT409'; END IF;
 IF p_object_id IS NULL OR p_version_id IS NULL OR p_etag IS NULL
 OR length(p_etag) NOT BETWEEN 3 AND 514 OR p_etag !~ '^"[!#-~]+"$' THEN
  RAISE EXCEPTION 'Invalid version identity' USING ERRCODE='22023'; END IF;
 SELECT * INTO b FROM yhub_live_private.recording_version_bindings WHERE job_id=p_id;
 IF FOUND THEN
  IF ROW(b.job_revision,b.source_evidence,b.verification,b.object_id,b.version_id,b.etag)
   IS DISTINCT FROM ROW(p_revision,p_evidence,p_verification,p_object_id,p_version_id,p_etag) THEN
   RAISE EXCEPTION 'Version binding conflict' USING ERRCODE='PT409'; END IF;
 ELSE
  INSERT INTO yhub_live_private.recording_version_bindings(job_id,job_revision,source_evidence,verification,object_id,version_id,etag)
  VALUES(p_id,p_revision,p_evidence,p_verification,p_object_id,p_version_id,p_etag);
  PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_version_bound',NULL,'version_bound');
 END IF;
 RETURN public.recording_version_binding(p_id,p_revision);
END;
$$;
REVOKE ALL ON FUNCTION public.recording_version_binding(uuid,integer),public.record_recording_version_binding(uuid,integer,jsonb,jsonb,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.recording_version_binding(uuid,integer),public.record_recording_version_binding(uuid,integer,jsonb,jsonb,uuid,uuid,text) TO service_role;
COMMIT;
