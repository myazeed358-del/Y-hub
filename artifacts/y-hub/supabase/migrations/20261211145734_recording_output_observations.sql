BEGIN;
-- Evidence of a bounded sample at a point in time, never a readiness certificate.
CREATE TABLE yhub_live_private.recording_output_observations(
 job_id uuid PRIMARY KEY REFERENCES yhub_live_private.recording_jobs(id),
 job_revision integer NOT NULL CHECK(job_revision>=0),
 provider_id text NOT NULL CHECK(provider_id ~ '^EG_[A-Za-z0-9_-]{1,128}$'),
 object_key text NOT NULL CHECK(object_key=job_id::text||'.mp4'),
 bytes bigint NOT NULL CHECK(bytes>=24),duration_ns bigint NOT NULL CHECK(duration_ns>0),
 etag text NOT NULL CHECK(etag ~ '^"[!#-~]{1,128}"$'),
 prefix_sha256 text NOT NULL CHECK(prefix_sha256 ~ '^[0-9a-f]{64}$'),
 observed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE yhub_live_private.recording_output_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recording_output_observations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recording_output_observations FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.recording_output_snapshot(p_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT yhub_live_private.job_receipt(j)||jsonb_build_object('provider_id',j.provider_id)
 FROM yhub_live_private.recording_jobs j WHERE id=p_id
 AND state='finished' AND provider_state='complete' AND provider_id IS NOT NULL
$$;

CREATE FUNCTION public.record_recording_output_observation(
 p_id uuid,p_revision integer,p_provider_id text,p_object_key text,
 p_bytes text,p_duration_ns text,p_etag text,p_prefix_sha256 text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j yhub_live_private.recording_jobs%ROWTYPE;o yhub_live_private.recording_output_observations%ROWTYPE;
 v_bytes bigint;v_duration bigint;
BEGIN
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 IF p_revision IS NULL OR j.revision<>p_revision OR j.state<>'finished' OR j.provider_state IS DISTINCT FROM 'complete'
 OR j.provider_id IS NULL OR j.provider_id IS DISTINCT FROM p_provider_id OR p_object_key IS DISTINCT FROM p_id::text||'.mp4' THEN
  RAISE EXCEPTION 'Recording output scope or revision conflict' USING ERRCODE='PT409'; END IF;
 IF p_bytes IS NULL OR p_bytes !~ '^[1-9][0-9]{0,18}$' OR p_duration_ns IS NULL OR p_duration_ns !~ '^[1-9][0-9]{0,18}$'
 OR p_etag IS NULL OR p_etag !~ '^"[!#-~]{1,128}"$' OR p_prefix_sha256 IS NULL OR p_prefix_sha256 !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Invalid recording output observation' USING ERRCODE='22023'; END IF;
 v_bytes:=p_bytes::bigint;v_duration:=p_duration_ns::bigint;
 IF v_bytes<24 THEN RAISE EXCEPTION 'Invalid recording output size' USING ERRCODE='22023'; END IF;
 SELECT * INTO o FROM yhub_live_private.recording_output_observations WHERE job_id=p_id;
 IF FOUND THEN
  IF ROW(o.job_revision,o.provider_id,o.object_key,o.bytes,o.duration_ns,o.etag,o.prefix_sha256)
    IS DISTINCT FROM ROW(p_revision,p_provider_id,p_object_key,v_bytes,v_duration,p_etag,p_prefix_sha256) THEN
   RAISE EXCEPTION 'Recording output observation conflict' USING ERRCODE='PT409'; END IF;
 ELSE
  INSERT INTO yhub_live_private.recording_output_observations(job_id,job_revision,provider_id,object_key,bytes,duration_ns,etag,prefix_sha256)
  VALUES(p_id,p_revision,p_provider_id,p_object_key,v_bytes,v_duration,p_etag,p_prefix_sha256);
  PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_output_observed',NULL,'sample_observed');
 END IF;
 RETURN jsonb_build_object('id',p_id,'revision',p_revision,'observed',true);
END;
$$;
REVOKE ALL ON FUNCTION public.recording_output_snapshot(uuid),public.record_recording_output_observation(uuid,integer,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.recording_output_snapshot(uuid),public.record_recording_output_observation(uuid,integer,text,text,text,text,text,text) TO service_role;
COMMIT;
