BEGIN;
-- Local decoding evidence only: no stored-object binding or catalog readiness.
CREATE TABLE yhub_live_private.recording_media_verifications(
 job_id uuid PRIMARY KEY REFERENCES yhub_live_private.recording_output_observations(job_id),
 job_revision integer NOT NULL CHECK(job_revision>=0),
 source_evidence jsonb NOT NULL CHECK(jsonb_typeof(source_evidence)='object'),
 profile text NOT NULL CHECK(profile='mp4-h264-aac-v1'),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 measured_duration_ns bigint NOT NULL CHECK(measured_duration_ns>0),
 decoded_frames bigint NOT NULL CHECK(decoded_frames>0),
 width integer NOT NULL CHECK(width>0),height integer NOT NULL CHECK(height>0),
 audio_codec text CHECK(audio_codec='aac'),
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE yhub_live_private.recording_media_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recording_media_verifications FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recording_media_verifications FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.recording_media_verification(p_id uuid,p_revision integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',v.job_id,'revision',v.job_revision,'profile',v.profile,'sha256',v.sha256,
  'bytes',v.source_evidence->>'bytes','measured_duration_ns',v.measured_duration_ns::text,
  'decoded_frames',v.decoded_frames::text,'width',v.width,'height',v.height,'audio_codec',v.audio_codec)
 FROM yhub_live_private.recording_media_verifications v
 WHERE v.job_id=p_id AND v.job_revision=p_revision
 AND v.source_evidence=public.recording_output_evidence(p_id,p_revision)
$$;

CREATE FUNCTION public.record_recording_media_verification(
 p_id uuid,p_revision integer,p_evidence jsonb,p_profile text,p_sha256 text,
 p_duration_ns text,p_frames text,p_width integer,p_height integer,p_audio_codec text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j yhub_live_private.recording_jobs%ROWTYPE;v yhub_live_private.recording_media_verifications%ROWTYPE;
 current_evidence jsonb;duration_value bigint;frames_value bigint;
BEGIN
 SELECT * INTO STRICT j FROM yhub_live_private.recording_jobs WHERE id=p_id FOR UPDATE;
 -- Same lock order as the observation writer; keep the source fixed until commit.
 PERFORM 1 FROM yhub_live_private.recording_output_observations WHERE job_id=p_id FOR UPDATE;
 current_evidence:=public.recording_output_evidence(p_id,p_revision);
 IF current_evidence IS NULL OR p_evidence IS DISTINCT FROM current_evidence THEN
  RAISE EXCEPTION 'Stale or conflicting media source evidence' USING ERRCODE='PT409'; END IF;
 IF p_profile IS DISTINCT FROM 'mp4-h264-aac-v1' OR p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$'
 OR p_duration_ns IS NULL OR p_duration_ns !~ '^[1-9][0-9]{0,18}$'
 OR p_frames IS NULL OR p_frames !~ '^[1-9][0-9]{0,18}$'
 OR p_width IS NULL OR p_width<=0 OR p_height IS NULL OR p_height<=0
 OR (p_audio_codec IS NOT NULL AND p_audio_codec<>'aac') THEN
  RAISE EXCEPTION 'Invalid local media verification' USING ERRCODE='22023'; END IF;
 duration_value:=p_duration_ns::bigint;frames_value:=p_frames::bigint;
 SELECT * INTO v FROM yhub_live_private.recording_media_verifications WHERE job_id=p_id;
 IF FOUND THEN
  IF ROW(v.job_revision,v.source_evidence,v.profile,v.sha256,v.measured_duration_ns,v.decoded_frames,v.width,v.height,v.audio_codec)
   IS DISTINCT FROM ROW(p_revision,p_evidence,p_profile,p_sha256,duration_value,frames_value,p_width,p_height,p_audio_codec) THEN
   RAISE EXCEPTION 'Local media verification conflict' USING ERRCODE='PT409'; END IF;
 ELSE
  INSERT INTO yhub_live_private.recording_media_verifications(job_id,job_revision,source_evidence,profile,sha256,measured_duration_ns,decoded_frames,width,height,audio_codec)
  VALUES(p_id,p_revision,p_evidence,p_profile,p_sha256,duration_value,frames_value,p_width,p_height,p_audio_codec);
  PERFORM yhub_live_private.audit_job(p_id,NULL,'recording_media_verified',NULL,'local_media_verified');
 END IF;
 RETURN jsonb_build_object('id',p_id,'revision',p_revision,'profile',p_profile,'sha256',p_sha256);
END;
$$;
REVOKE ALL ON FUNCTION public.recording_media_verification(uuid,integer),public.record_recording_media_verification(uuid,integer,jsonb,text,text,text,text,integer,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.recording_media_verification(uuid,integer),public.record_recording_media_verification(uuid,integer,jsonb,text,text,text,text,integer,integer,text) TO service_role;
COMMIT;
