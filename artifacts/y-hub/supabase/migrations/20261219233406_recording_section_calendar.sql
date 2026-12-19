BEGIN;

-- Each course UUID identifies a section. Keep the trusted import separate from
-- the editable term label. Identical imports are safe to retry.
CREATE TABLE yhub_live_private.recording_section_calendars (
  course_id uuid PRIMARY KEY REFERENCES public.courses(id) ON DELETE CASCADE,
  source_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  CHECK (isfinite(starts_at) AND isfinite(ends_at) AND ends_at > starts_at)
);
ALTER TABLE yhub_live_private.recording_section_calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE yhub_live_private.recording_section_calendars FORCE ROW LEVEL SECURITY;
REVOKE ALL ON yhub_live_private.recording_section_calendars FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.import_recording_section_calendar(
  p_course uuid, p_source uuid, p_starts_at timestamptz, p_ends_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE
  stored yhub_live_private.recording_section_calendars%ROWTYPE;
  receipt jsonb;
  event_id uuid;
BEGIN
  IF p_course IS NULL OR p_source IS NULL OR p_starts_at IS NULL OR p_ends_at IS NULL
     OR NOT isfinite(p_starts_at) OR NOT isfinite(p_ends_at)
     OR p_ends_at <= p_starts_at OR p_ends_at > p_starts_at + interval '2 years' THEN
    RAISE EXCEPTION 'Invalid recording section calendar' USING ERRCODE='22023';
  END IF;
  receipt := jsonb_build_object('course',p_course,'source',p_source,'starts_at',p_starts_at,'ends_at',p_ends_at);
  INSERT INTO yhub_live_private.recording_section_calendars(course_id,source_id,starts_at,ends_at)
    VALUES(p_course,p_source,p_starts_at,p_ends_at) ON CONFLICT(course_id) DO NOTHING;

  IF FOUND THEN
    INSERT INTO public.audit_events(actor_role,actor_name,operation,actions,entity_type,entity_id,
        sensitivity,super_admin_only,old_values,new_values,context,search_document)
      VALUES('system','','INSERT',ARRAY['recording_section_calendar_imported'],'recording_section_calendar',
        p_course,'high',true,'{}',receipt,'{}',to_tsvector('simple','recording_section_calendar_imported'))
      RETURNING id INTO event_id;
    PERFORM yhub_audit_private.record_people(event_id,'{}','{}',true);
  ELSE
    SELECT * INTO STRICT stored FROM yhub_live_private.recording_section_calendars
      WHERE course_id=p_course FOR SHARE;
    IF ROW(stored.source_id,stored.starts_at,stored.ends_at) IS DISTINCT FROM ROW(p_source,p_starts_at,p_ends_at) THEN
      RAISE EXCEPTION 'Recording section calendar conflict' USING ERRCODE='PT409';
    END IF;
  END IF;
  RETURN receipt;
END;
$$;

CREATE FUNCTION public.register_bound_section_recording(p_job uuid,p_revision integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE
  job yhub_live_private.recording_jobs%ROWTYPE;
  lecture public.academic_lectures%ROWTYPE;
  calendar yhub_live_private.recording_section_calendars%ROWTYPE;
BEGIN
  SELECT * INTO job FROM yhub_live_private.recording_jobs WHERE id=p_job FOR SHARE;
  IF NOT FOUND OR job.revision IS DISTINCT FROM p_revision OR public.recording_version_binding(p_job,p_revision) IS NULL THEN
    RAISE EXCEPTION 'Current bound recording required' USING ERRCODE='PT409';
  END IF;
  SELECT * INTO lecture FROM public.academic_lectures
    WHERE id=job.lecture_id AND delivery_mode='online' AND NOT cancelled FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recording lecture unavailable' USING ERRCODE='PT409';
  END IF;
  SELECT * INTO calendar FROM yhub_live_private.recording_section_calendars
    WHERE course_id=lecture.course_id FOR SHARE;
  IF NOT FOUND OR lecture.starts_at < calendar.starts_at OR lecture.ends_at > calendar.ends_at
     OR calendar.ends_at + interval '30 days' <= clock_timestamp() THEN
    RAISE EXCEPTION 'Current section calendar required' USING ERRCODE='PT409';
  END IF;
  RETURN public.register_lecture_recording(job.id,lecture.id,calendar.ends_at);
END;
$$;
REVOKE ALL ON FUNCTION public.import_recording_section_calendar(uuid,uuid,timestamptz,timestamptz),
  public.register_bound_section_recording(uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_recording_section_calendar(uuid,uuid,timestamptz,timestamptz),
  public.register_bound_section_recording(uuid,integer) TO service_role;

COMMIT;
