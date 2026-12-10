-- Decisions48/49/53: private catalog and current-assignment access foundation.
-- No recording provider, public bucket, media URL, or delivery endpoint is enabled.
BEGIN;
CREATE TABLE yhub_live_private.recordings (
 id uuid PRIMARY KEY,
 -- Preserve metadata on academic deletion; all access still requires a live join.
 lecture_id uuid NOT NULL,
 semester_ends_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'processing' CHECK(state IN ('processing','ready','failed')),
 view_enabled boolean NOT NULL DEFAULT false,
 download_enabled boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(NOT download_enabled OR view_enabled),
 CHECK(expires_at>semester_ends_at)
);
CREATE INDEX recordings_lecture_page ON yhub_live_private.recordings(lecture_id,created_at DESC,id DESC);
ALTER TABLE yhub_live_private.recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recordings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recordings FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION yhub_live_private.recording_manager(p_course uuid,p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.users u JOIN public.courses c ON c.id=p_course WHERE u.id=p_user
 AND (u.role IN ('admin','super_admin') OR (u.role='instructor' AND c.instructor_id=u.id)))
$$;
CREATE FUNCTION yhub_live_private.recording_allowed(p_recording uuid,p_user uuid,p_download boolean) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id
 WHERE r.id=p_recording AND r.state='ready' AND r.expires_at>statement_timestamp() AND p_download IS NOT NULL
 AND (NOT p_download OR r.download_enabled) AND (yhub_live_private.recording_manager(l.course_id,p_user)
 OR (r.view_enabled AND EXISTS(SELECT 1 FROM public.users u JOIN public.course_enrollments e ON e.student_id=u.id
 WHERE u.id=p_user AND u.role='student' AND e.course_id=l.course_id AND e.status='active'))))
$$;
CREATE FUNCTION yhub_live_private.audit_recording(p_id uuid,p_actor uuid,p_action text,p_old jsonb,p_new jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_role text:='system';v_name text:='';v_event uuid;v_lecture uuid;
BEGIN
 IF p_actor IS NOT NULL THEN SELECT role,left(full_name,150) INTO v_role,v_name FROM public.users WHERE id=p_actor; END IF;
 SELECT lecture_id INTO STRICT v_lecture FROM yhub_live_private.recordings WHERE id=p_id;
 INSERT INTO public.audit_events(actor_id,actor_role,actor_name,operation,actions,entity_type,entity_id,sensitivity,
 super_admin_only,old_values,new_values,context,search_document)
 VALUES(p_actor,v_role,coalesce(v_name,''),CASE WHEN p_action='recording_registered' THEN 'INSERT' ELSE 'UPDATE' END,
 ARRAY[p_action],'lecture_recordings',p_id,'high',true,p_old,p_new,jsonb_build_object('lecture_id',v_lecture),to_tsvector('simple',p_action)) RETURNING id INTO v_event;
 PERFORM yhub_audit_private.record_people(v_event,'{}','{}',true);
END;
$$;
REVOKE ALL ON FUNCTION yhub_live_private.recording_manager(uuid,uuid),yhub_live_private.recording_allowed(uuid,uuid,boolean),yhub_live_private.audit_recording(uuid,uuid,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
-- Future trusted ingest supplies an authoritative term end; do not guess it from
-- courses.academic_term (free text). Registration is idempotent by server job UUID.
CREATE FUNCTION public.register_lecture_recording(p_id uuid,p_lecture uuid,p_semester_end timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE v_l public.academic_lectures%ROWTYPE;v_r yhub_live_private.recordings%ROWTYPE;
BEGIN
 SELECT * INTO v_l FROM public.academic_lectures WHERE id=p_lecture AND delivery_mode='online' FOR SHARE;
 IF v_l.id IS NULL OR p_id IS NULL OR p_semester_end IS NULL OR NOT isfinite(p_semester_end)
 OR p_semester_end<v_l.ends_at OR p_semester_end>v_l.starts_at+interval '2 years' THEN
  RAISE EXCEPTION 'Invalid recording registration' USING ERRCODE='22023';
 END IF;
 INSERT INTO yhub_live_private.recordings(id,lecture_id,semester_ends_at,expires_at)
 VALUES(p_id,p_lecture,p_semester_end,p_semester_end+interval '30 days') ON CONFLICT(id) DO NOTHING;
 IF FOUND THEN
  PERFORM yhub_live_private.audit_recording(p_id,NULL,'recording_registered','{}',jsonb_build_object('state','processing','expires_at',p_semester_end+interval '30 days'));
 END IF;
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 IF v_r.lecture_id<>p_lecture OR v_r.semester_ends_at<>p_semester_end THEN
  RAISE EXCEPTION 'Recording registration conflict' USING ERRCODE='PT409';
 END IF;
 RETURN jsonb_build_object('id',v_r.id,'state',v_r.state,'revision',v_r.revision,'expires_at',v_r.expires_at);
END;
$$;
-- A future worker must verify actual provider completion before marking ready.
-- These receipts manage metadata only; no media object or URL is claimed here.
CREATE FUNCTION public.finish_lecture_recording(p_id uuid,p_state text,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_r yhub_live_private.recordings%ROWTYPE;
BEGIN
 IF p_state IS NULL OR p_state NOT IN ('ready','failed') OR p_revision IS NULL THEN RAISE EXCEPTION 'Invalid recording result' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 IF v_r.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed' USING ERRCODE='PT409'; END IF;
 IF v_r.state=p_state THEN RETURN jsonb_build_object('id',v_r.id,'state',v_r.state,'revision',v_r.revision); END IF;
 IF v_r.state<>'processing' THEN RAISE EXCEPTION 'Recording already finalized' USING ERRCODE='PT409'; END IF;
 UPDATE yhub_live_private.recordings SET state=p_state,revision=revision+1 WHERE id=p_id;
 PERFORM yhub_live_private.audit_recording(p_id,NULL,'recording_state_changed',jsonb_build_object('state',v_r.state),jsonb_build_object('state',p_state));
 RETURN jsonb_build_object('id',p_id,'state',p_state,'revision',v_r.revision+1);
END;
$$;
CREATE FUNCTION public.lecture_recording_allowed(p_recording uuid,p_user uuid,p_download boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT yhub_live_private.recording_allowed(p_recording,p_user,p_download)
$$;
CREATE FUNCTION public.set_lecture_recording_policy(p_id uuid,p_view boolean,p_download boolean,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;v_r yhub_live_private.recordings%ROWTYPE;
BEGIN
 SELECT l.course_id INTO v_course FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id WHERE r.id=p_id;
 PERFORM yhub_attendance_private.lock_manager(v_course);
 SELECT * INTO STRICT v_r FROM yhub_live_private.recordings WHERE id=p_id FOR UPDATE;
 IF p_view IS NULL OR p_download IS NULL OR p_revision IS NULL OR (p_download AND NOT p_view) THEN RAISE EXCEPTION 'Invalid recording policy' USING ERRCODE='22023'; END IF;
 IF v_r.revision<>p_revision THEN RAISE EXCEPTION 'Recording changed; reload' USING ERRCODE='PT409'; END IF;
 IF v_r.state<>'ready' OR v_r.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Recording unavailable' USING ERRCODE='PT409'; END IF;
 IF (v_r.view_enabled,v_r.download_enabled) IS DISTINCT FROM (p_view,p_download) THEN
  UPDATE yhub_live_private.recordings SET view_enabled=p_view,download_enabled=p_download,revision=revision+1 WHERE id=p_id;
  PERFORM yhub_live_private.audit_recording(p_id,auth.uid(),'recording_access_changed',jsonb_build_object('view_enabled',v_r.view_enabled,'download_enabled',v_r.download_enabled),jsonb_build_object('view_enabled',p_view,'download_enabled',p_download));
 END IF;
 SELECT * INTO v_r FROM yhub_live_private.recordings WHERE id=p_id;
 RETURN jsonb_build_object('id',p_id,'revision',v_r.revision,'view_enabled',v_r.view_enabled,'download_enabled',v_r.download_enabled);
END;
$$;
CREATE FUNCTION public.list_lecture_recordings(p_course uuid,p_before_time timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL,p_limit integer DEFAULT 26) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_manager boolean;v_rows jsonb;
BEGIN
 v_manager:=yhub_live_private.recording_manager(p_course,auth.uid());
 IF NOT v_manager AND NOT yhub_attendance_private.enrolled(p_course) THEN RAISE EXCEPTION 'Recording access denied' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit<1 OR p_limit>26 OR ((p_before_time IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Invalid recording page' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id DESC),'[]') INTO v_rows FROM (
  SELECT r.id,r.lecture_id,l.title AS lecture_title,r.state,r.view_enabled,r.download_enabled,r.revision,r.created_at,r.expires_at,
   r.expires_at<=statement_timestamp() AS expired
  FROM yhub_live_private.recordings r JOIN public.academic_lectures l ON l.id=r.lecture_id
  WHERE l.course_id=p_course AND (v_manager OR yhub_live_private.recording_allowed(r.id,auth.uid(),false))
  AND (p_before_time IS NULL OR (r.created_at,r.id)<(p_before_time,p_before_id))
  ORDER BY r.created_at DESC,r.id DESC LIMIT p_limit
 ) page;
 RETURN jsonb_build_object('can_manage',v_manager,'recordings',v_rows);
END;
$$;
REVOKE ALL ON FUNCTION public.register_lecture_recording(uuid,uuid,timestamptz),public.finish_lecture_recording(uuid,text,integer),public.lecture_recording_allowed(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.register_lecture_recording(uuid,uuid,timestamptz),public.finish_lecture_recording(uuid,text,integer),public.lecture_recording_allowed(uuid,uuid,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.set_lecture_recording_policy(uuid,boolean,boolean,integer),public.list_lecture_recordings(uuid,timestamptz,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_lecture_recording_policy(uuid,boolean,boolean,integer),public.list_lecture_recordings(uuid,timestamptz,uuid,integer) TO authenticated;
COMMIT;
