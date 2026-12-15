BEGIN;
-- Read-only bridge: catalog IDs are server job UUIDs, and lecture scope must match.
-- No registration, readiness transition, user grant or object mutation.
CREATE FUNCTION public.lecture_recording_delivery(p_recording uuid,p_user uuid,p_download boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.recording_version_binding(j.id,j.revision)
  || jsonb_build_object('catalog_revision',r.revision)
 FROM yhub_live_private.recordings r
 JOIN yhub_live_private.recording_jobs j ON j.id=r.id AND j.lecture_id=r.lecture_id
 WHERE r.id=p_recording AND yhub_live_private.recording_allowed(r.id,p_user,p_download)
$$;
REVOKE ALL ON FUNCTION public.lecture_recording_delivery(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.lecture_recording_delivery(uuid,uuid,boolean) TO service_role;
COMMIT;
