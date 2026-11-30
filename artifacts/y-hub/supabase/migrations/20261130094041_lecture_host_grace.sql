-- Decision58: durable host observations and irreversible logical room closure.
-- No scheduler installation, provider deployment, or recording deletion.
BEGIN;
CREATE TABLE yhub_live_private.room_lifecycle (
 lecture_id uuid PRIMARY KEY REFERENCES public.academic_lectures(id) ON DELETE CASCADE,
 revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 host_seen boolean NOT NULL DEFAULT false,
 last_observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 absent_since timestamptz,
 closed_at timestamptz,
 close_reason text CHECK(close_reason IN ('explicit','host_absent')),
 CHECK((closed_at IS NULL)=(close_reason IS NULL))
);
CREATE INDEX room_lifecycle_watch_due ON yhub_live_private.room_lifecycle(last_observed_at,lecture_id) WHERE host_seen AND closed_at IS NULL;
ALTER TABLE yhub_live_private.room_lifecycle ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.room_lifecycle FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.room_lifecycle FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION yhub_live_private.allowed(p_lecture uuid,p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.academic_lectures l JOIN public.courses c ON c.id=l.course_id JOIN public.users u ON u.id=p_user
 WHERE l.id=p_lecture AND l.delivery_mode='online' AND NOT l.cancelled AND statement_timestamp() BETWEEN l.starts_at-interval '15 minutes' AND l.ends_at
 AND NOT EXISTS(SELECT 1 FROM yhub_live_private.room_lifecycle s WHERE s.lecture_id=l.id AND s.closed_at IS NOT NULL)
 AND (u.role IN ('admin','super_admin') OR (u.role='instructor' AND c.instructor_id=u.id) OR (u.role='student'
 AND EXISTS(SELECT 1 FROM public.course_enrollments e WHERE e.course_id=c.id AND e.student_id=u.id AND e.status='active')
 AND NOT EXISTS(SELECT 1 FROM public.lecture_access_blocks b WHERE b.lecture_id=l.id AND b.student_id=u.id))))
$$;
CREATE FUNCTION yhub_live_private.close_room(p_lecture uuid,p_reason text,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_role text:='system';v_name text:='';v_id uuid;
BEGIN
 UPDATE yhub_live_private.room_lifecycle SET closed_at=clock_timestamp(),close_reason=p_reason
 WHERE lecture_id=p_lecture AND closed_at IS NULL;
 IF NOT FOUND THEN RETURN; END IF;
 IF p_actor IS NOT NULL THEN SELECT role,left(full_name,150) INTO v_role,v_name FROM public.users WHERE id=p_actor; END IF;
 INSERT INTO public.audit_events(actor_id,actor_role,actor_name,operation,actions,entity_type,entity_id,sensitivity,
 super_admin_only,old_values,new_values,context,search_document)
 VALUES(p_actor,v_role,coalesce(v_name,''),'UPDATE',ARRAY['lecture_ended'],'online_lecture_lifecycle',p_lecture,'high',true,
 '{}',jsonb_build_object('closed',true,'reason',p_reason),'{}',to_tsvector('simple','lecture_ended')) RETURNING id INTO v_id;
 PERFORM yhub_audit_private.record_people(v_id,'{}','{}',true);
END;
$$;
REVOKE ALL ON FUNCTION yhub_live_private.close_room(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.end_online_lecture(p_lecture uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_course uuid;
BEGIN
 SELECT course_id INTO v_course FROM public.academic_lectures WHERE id=p_lecture AND delivery_mode='online';
 PERFORM yhub_attendance_private.lock_manager(v_course);
 PERFORM id FROM public.academic_lectures WHERE id=p_lecture FOR UPDATE;
 INSERT INTO yhub_live_private.room_lifecycle(lecture_id) VALUES(p_lecture) ON CONFLICT DO NOTHING;
 PERFORM 1 FROM yhub_live_private.room_lifecycle WHERE lecture_id=p_lecture FOR UPDATE;
 PERFORM yhub_live_private.close_room(p_lecture,'explicit',auth.uid());
 RETURN jsonb_build_object('room','yhub-lecture-'||p_lecture::text,'closed',true);
END;
$$;
-- Ticket allocation precedes the provider read. A newer ticket invalidates older
-- observations, including overlapping scheduler runs with out-of-order responses.
CREATE FUNCTION public.begin_lecture_observation(p_lecture uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_state yhub_live_private.room_lifecycle%ROWTYPE;
BEGIN
 PERFORM id FROM public.academic_lectures WHERE id=p_lecture AND delivery_mode='online' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Online lecture unavailable' USING ERRCODE='22023'; END IF;
 INSERT INTO yhub_live_private.room_lifecycle(lecture_id) VALUES(p_lecture) ON CONFLICT DO NOTHING;
 UPDATE yhub_live_private.room_lifecycle SET revision=revision+1,last_observed_at=clock_timestamp() WHERE lecture_id=p_lecture RETURNING * INTO v_state;
 RETURN jsonb_build_object('room','yhub-lecture-'||p_lecture::text,'revision',v_state.revision,'closed',v_state.closed_at IS NOT NULL);
END;
$$;
CREATE FUNCTION public.observe_lecture_hosts(p_lecture uuid,p_revision bigint,p_present uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_state yhub_live_private.room_lifecycle%ROWTYPE;v_host boolean;
BEGIN
 IF p_present IS NULL OR cardinality(p_present)>1000 OR (cardinality(p_present)>0 AND array_ndims(p_present)<>1)
 OR array_position(p_present,NULL) IS NOT NULL OR p_revision IS NULL OR p_revision<1 THEN
  RAISE EXCEPTION 'Invalid host observation' USING ERRCODE='22023';
 END IF;
 PERFORM id FROM public.academic_lectures WHERE id=p_lecture FOR UPDATE;
 SELECT * INTO STRICT v_state FROM yhub_live_private.room_lifecycle WHERE lecture_id=p_lecture FOR UPDATE;
 IF v_state.revision<>p_revision THEN
  RETURN jsonb_build_object('room','yhub-lecture-'||p_lecture::text,'closed',v_state.closed_at IS NOT NULL,'stale',true);
 END IF;
 -- Consume the ticket so an identical observation cannot advance the deadline twice.
 UPDATE yhub_live_private.room_lifecycle SET revision=revision+1 WHERE lecture_id=p_lecture;
 IF v_state.closed_at IS NULL THEN
  SELECT EXISTS(SELECT 1 FROM public.users u WHERE u.id=ANY(p_present) AND u.role IN ('instructor','admin','super_admin')
   AND yhub_live_private.allowed(p_lecture,u.id)) INTO v_host;
  IF v_host THEN
   UPDATE yhub_live_private.room_lifecycle SET host_seen=true,absent_since=NULL WHERE lecture_id=p_lecture;
  ELSIF v_state.host_seen THEN
   IF v_state.absent_since IS NULL THEN
    UPDATE yhub_live_private.room_lifecycle SET absent_since=clock_timestamp() WHERE lecture_id=p_lecture;
   ELSIF clock_timestamp()>=v_state.absent_since+interval '5 minutes' THEN
    PERFORM yhub_live_private.close_room(p_lecture,'host_absent',NULL);
   END IF;
  END IF;
 END IF;
 SELECT * INTO v_state FROM yhub_live_private.room_lifecycle WHERE lecture_id=p_lecture;
 RETURN jsonb_build_object('room','yhub-lecture-'||p_lecture::text,'closed',v_state.closed_at IS NOT NULL,'stale',false,
  'grace_until',v_state.absent_since+interval '5 minutes');
END;
$$;
REVOKE ALL ON FUNCTION public.end_online_lecture(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.end_online_lecture(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.begin_lecture_observation(uuid),public.observe_lecture_hosts(uuid,bigint,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.begin_lecture_observation(uuid),public.observe_lecture_hosts(uuid,bigint,uuid[]) TO service_role;
-- Allocate tickets before ListRooms so disappeared empty rooms are observed too.
-- Oldest-first bounded selection; acquire parent locks in UUID order across workers.
CREATE FUNCTION public.begin_lecture_watch_batch() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid;v_result jsonb:='[]';
BEGIN
 FOR v_id IN SELECT lecture_id FROM (
  SELECT lecture_id FROM yhub_live_private.room_lifecycle WHERE host_seen AND closed_at IS NULL
  ORDER BY last_observed_at,lecture_id LIMIT 100
 ) pending ORDER BY lecture_id
 LOOP
  v_result:=v_result||jsonb_build_array(public.begin_lecture_observation(v_id));
 END LOOP;
 RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.begin_lecture_watch_batch() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.begin_lecture_watch_batch() TO service_role;
COMMIT;
