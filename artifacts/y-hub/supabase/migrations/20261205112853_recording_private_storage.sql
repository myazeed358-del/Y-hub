-- Dedicated gateway-only media bucket. No objects are uploaded or changed here.
BEGIN;
INSERT INTO storage.buckets(id,name,public) VALUES('lecture-recordings','lecture-recordings',false) ON CONFLICT(id) DO NOTHING;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='lecture-recordings' AND public=false) THEN
  RAISE EXCEPTION 'Existing recording bucket is not private; review before provisioning';
 END IF;
END $$;
-- Restrictive policy remains effective even if another permissive policy grants
-- owners/admins broad storage access. Service-only processing/delivery bypasses RLS.
CREATE POLICY recording_gateway_only ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id<>'lecture-recordings') WITH CHECK(bucket_id<>'lecture-recordings');
COMMIT;
