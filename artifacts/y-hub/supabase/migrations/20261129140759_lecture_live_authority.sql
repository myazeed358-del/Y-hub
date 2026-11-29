-- Decision67: authoritative role snapshot for the trusted provider reconciler.
-- Course reassignment is already transactionally audited by the course trigger.
BEGIN;
CREATE FUNCTION public.lecture_participant_authority(p_lecture uuid,p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('identity',p_user,'room','yhub-lecture-'||p_lecture::text,
  'allowed',yhub_live_private.allowed(p_lecture,p_user),
  'moderator',yhub_live_private.allowed(p_lecture,p_user) AND EXISTS(
   SELECT 1 FROM public.users WHERE id=p_user AND role IN ('instructor','admin','super_admin')))
$$;
REVOKE ALL ON FUNCTION public.lecture_participant_authority(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.lecture_participant_authority(uuid,uuid) TO service_role;
COMMIT;
