import datetime
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor

from support import A, I, O, S, course, run, value
from test_recording_catalog import service
import test_recording_version_bindings as bindings

NOW = datetime.datetime.now(datetime.timezone.utc)
START = (NOW - datetime.timedelta(days=10)).isoformat()
END = (NOW + datetime.timedelta(days=90)).isoformat()


def calendar(section, source, start=START, end=END):
    return f"public.import_recording_section_calendar('{section}','{source}','{start}','{end}')"


def register(job):
    return f"public.register_bound_section_recording('{job['id']}',{job['revision']})"


def as_service(expr):
    return run('SET LOCAL ROLE service_role; SELECT ' + expr, check=False)


class RecordingCalendar(unittest.TestCase):
    def test_same_import_once_and_conflicting_concurrent_sources(self):
        section = course()
        calls = [calendar(section, uuid.uuid4()) for _ in range(2)]
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(as_service, calls))
        self.assertEqual(sorted(x.returncode == 0 for x in results), [False, True])
        winner = next(i for i, x in enumerate(results) if x.returncode == 0)
        self.assertEqual(service(calls[winner])['course'], section)
        self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{section}' AND actions=ARRAY['recording_section_calendar_imported'] AND super_admin_only"), '1')

    def test_invalid_intervals_and_failed_audit_leave_no_import(self):
        section, source = course(), uuid.uuid4()
        for start, end in [(END, END), (END, START), (START, 'infinity'), ('-infinity', END), ('2020-01-01', '2023-01-01')]:
            self.assertNotEqual(as_service(calendar(section, source, start, end)).returncode, 0)
        call = calendar(section, source)
        result = run("CREATE FUNCTION pg_temp.reject_calendar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit unavailable'; END $$; CREATE TRIGGER reject_calendar BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_calendar(); SET LOCAL ROLE service_role; SELECT " + call, check=False)
        self.assertIn('audit unavailable', result.stderr)
        self.assertEqual(value(f"SELECT count(*) FROM yhub_live_private.recording_section_calendars WHERE course_id='{section}'"), '0')

    def test_missing_foreign_and_out_of_window_calendars_fail_closed(self):
        section, lecture, _, job = bindings.prepared()
        service(bindings.expression(job))
        run(f"UPDATE public.courses SET academic_term='2030' WHERE id='{section}'")
        service(calendar(course(), uuid.uuid4()))
        self.assertNotEqual(as_service(register(job)).returncode, 0)
        service(calendar(section, uuid.uuid4(), END, (NOW + datetime.timedelta(days=100)).isoformat()))
        self.assertNotEqual(as_service(register(job)).returncode, 0)
        self.assertEqual(value(f"SELECT count(*) FROM yhub_live_private.recordings WHERE lecture_id='{lecture}'"), '0')

    def test_bound_job_uses_calendar_expiry_and_stays_private(self):
        section, lecture, _, job = bindings.prepared()
        service(calendar(section, uuid.uuid4()))
        self.assertNotEqual(as_service(register(job)).returncode, 0)
        service(bindings.expression(job))
        self.assertNotEqual(as_service(register({**job, 'revision': job['revision']-1})).returncode, 0)
        receipt = service(register(job))
        self.assertEqual(receipt, service(register(job)))
        self.assertEqual((receipt['id'], receipt['state'], receipt['revision']), (job['id'], 'processing', 0))
        self.assertEqual(datetime.datetime.fromisoformat(receipt['expires_at']), datetime.datetime.fromisoformat(END) + datetime.timedelta(days=30))
        self.assertEqual(value(f"SELECT NOT(view_enabled OR download_enabled) FROM yhub_live_private.recordings WHERE id='{job['id']}'"), 't')
        run(f"UPDATE public.academic_lectures SET cancelled=true WHERE id='{lecture}'")
        self.assertNotEqual(as_service(register(job)).returncode, 0)

    def test_conflicting_legacy_catalog_is_not_rewritten(self):
        section, lecture, _, job = bindings.prepared()
        service(bindings.expression(job))
        service(calendar(section, uuid.uuid4()))
        original = service(f"public.register_lecture_recording('{job['id']}','{lecture}','{END}'::timestamptz + interval '1 day')")
        self.assertIn('registration conflict', as_service(register(job)).stderr)
        self.assertEqual(datetime.datetime.fromisoformat(original['expires_at']), datetime.datetime.fromisoformat(END) + datetime.timedelta(days=31))
        self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{job['id']}' AND actions=ARRAY['recording_registered']"), '1')

    def test_direct_table_and_browser_execution_denied(self):
        section, source = course(), uuid.uuid4()
        for actor in (A, I, O, S):
            for expr in [calendar(section, source), f"public.register_bound_section_recording('{source}',0)"]:
                self.assertIn('permission denied', run('SELECT '+expr, actor, False).stderr)
        for role in ['anon','authenticated','service_role']:
            self.assertNotEqual(run(f'SET LOCAL ROLE {role}; SELECT * FROM yhub_live_private.recording_section_calendars', check=False).returncode, 0)
