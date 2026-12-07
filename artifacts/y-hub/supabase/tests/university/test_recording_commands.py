import json,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_lectures import setup_session
from test_recording_catalog import service

def reserve(l,request=None,actor=I):return json.loads(value(f"SELECT public.request_recording_start('{l}','{request or uuid.uuid4()}')",actor))
def latest(l,actor=I):return json.loads(value(f"SELECT coalesce(public.latest_recording_job('{l}'),'null'::jsonb)",actor))
def claim(j,action='start'):return service(f"coalesce(public.claim_recording_command('{j['id']}','{action}'),'null'::jsonb)")
def ack(t,state='active',provider=None):
 provider=provider or 'EG_'+t['id'].replace('-','')
 return service(f"public.complete_recording_command('{t['id']}','{t['token']}','{provider}','{state}')")
def stop(j,actor=I):return json.loads(value(f"SELECT public.request_recording_stop('{j['id']}',{j['revision']})",actor))
class RecordingCommands(unittest.TestCase):
 def test_idempotency_and_one_open_recording(self):
  c,l,u,_=setup_session();request=uuid.uuid4();j=reserve(l,request);self.assertEqual(j,reserve(l,request));self.assertNotIn('dispatch_token',j)
  self.assertNotEqual(run(f"SELECT public.request_recording_start('{l}','{uuid.uuid4()}')",I,False).returncode,0)
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions=ARRAY['recording_start_requested']"),'1')
 def test_concurrent_start_requests_have_one_winner(self):
  c,l,u,_=setup_session()
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:run(f"SELECT public.request_recording_start('{l}','{uuid.uuid4()}')",I,False),range(2)))
  self.assertEqual(sum(r.returncode==0 for r in results),1)
 def test_concurrent_workers_get_only_one_dispatch_ticket(self):
  c,l,u,_=setup_session();j=reserve(l)
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:claim(j),range(2)))
  self.assertEqual(sum(t is not None for t in results),1);self.assertIsNone(claim(j))
 def test_students_foreign_instructors_and_browser_forgery_denied(self):
  c,l,u,_=setup_session()
  for actor in [u,O]:
   self.assertNotEqual(run(f"SELECT public.request_recording_start('{l}','{uuid.uuid4()}')",actor,False).returncode,0)
   self.assertNotEqual(run(f"SELECT public.latest_recording_job('{l}')",actor,False).returncode,0)
  j=reserve(l)
  for actor in [u,I,A,S]:
   self.assertNotEqual(run(f"SELECT public.claim_recording_command('{j['id']}','start')",actor,False).returncode,0)
   self.assertNotEqual(run(f"SELECT public.complete_recording_command('{j['id']}','{uuid.uuid4()}','EG_fake','active')",actor,False).returncode,0)
  self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT * FROM yhub_live_private.recording_jobs',check=False).returncode,0)
 def test_reassignment_between_reservation_and_dispatch_cancels_start(self):
  c,l,u,_=setup_session();j=reserve(l);run(f"UPDATE public.courses SET instructor_id='{O}' WHERE id='{c}'")
  self.assertIsNone(claim(j));self.assertEqual(latest(l,O)['state'],'cancelled');new=reserve(l,actor=O);self.assertIsNotNone(claim(new))
 def test_closure_before_dispatch_cancels_but_closure_after_start_does_not_prevent_stop(self):
  c,l,u,_=setup_session();j=reserve(l);value(f"SELECT public.end_online_lecture('{l}')",I);self.assertIsNone(claim(j));self.assertEqual(latest(l)['state'],'cancelled')
  c,l,u,_=setup_session();j=ack(claim(reserve(l)));value(f"SELECT public.end_online_lecture('{l}')",I);queued=stop(j);self.assertIsNotNone(claim(queued,'stop'))
 def test_uncertain_start_blocks_retry_without_expiring_reservation(self):
  c,l,u,_=setup_session();j=reserve(l);t=claim(j);result=ack(t,'unknown');self.assertEqual(result['state'],'uncertain');self.assertIsNone(claim(j))
  run(f"UPDATE yhub_live_private.recording_jobs SET created_at=clock_timestamp()-interval '1 year' WHERE id='{j['id']}'")
  self.assertNotEqual(run(f"SELECT public.request_recording_start('{l}','{uuid.uuid4()}')",I,False).returncode,0)
  self.assertNotEqual(run(f"SELECT public.request_recording_stop('{j['id']}',{result['revision']})",I,False).returncode,0)
 def test_cancel_queued_start_requires_no_provider_call(self):
  c,l,u,_=setup_session();j=reserve(l);self.assertEqual(stop(j)['state'],'cancelled');self.assertIsNone(claim(j));self.assertNotEqual(reserve(l)['id'],j['id'])
 def test_receipts_are_fenced_and_final_state_allows_next_recording(self):
  c,l,u,_=setup_session();j=reserve(l);t=claim(j);active=ack(t)
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.complete_recording_command('{t['id']}','{t['token']}','EG_fake','active')",check=False).returncode,0)
  queued=stop(active);t2=claim(queued,'stop');done=ack(t2,'complete');self.assertEqual(done['state'],'finished');self.assertNotEqual(reserve(l)['id'],j['id'])
 def test_stop_uses_current_manager_and_revision(self):
  c,l,u,_=setup_session();active=ack(claim(reserve(l)));run(f"UPDATE public.courses SET instructor_id='{O}' WHERE id='{c}'")
  self.assertNotEqual(run(f"SELECT public.request_recording_stop('{active['id']}',{active['revision']})",I,False).returncode,0)
  queued=stop(active,O);self.assertNotEqual(run(f"SELECT public.request_recording_stop('{active['id']}',{active['revision']})",O,False).returncode,0);self.assertIsNotNone(claim(queued,'stop'))
 def test_audit_failure_rolls_back_reservation(self):
  c,l,u,_=setup_session();result=run(f"CREATE FUNCTION pg_temp.fail_command_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic command audit failure'; END $$; CREATE TRIGGER fail_command_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_command_audit(); SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='{I}';SELECT public.request_recording_start('{l}','{uuid.uuid4()}')",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic command audit failure',result.stderr);self.assertIsNone(latest(l))
 def test_invalid_results_do_not_consume_valid_dispatch(self):
  c,l,u,_=setup_session();j=reserve(l);t=claim(j)
  for state,provider in [('invented','EG_test'),('active','bad')]:
   self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.complete_recording_command('{j['id']}','{t['token']}','{provider}','{state}')",check=False).returncode,0)
  self.assertEqual(ack(t)['state'],'submitted')

 def test_expired_queued_lecture_is_cancelled_before_dispatch(self):
  c,l,u,_=setup_session();j=reserve(l)
  run(f"UPDATE public.academic_lectures SET starts_at=clock_timestamp()-interval '2 hours',ends_at=clock_timestamp()-interval '1 hour' WHERE id='{l}'")
  self.assertIsNone(claim(j));self.assertEqual(latest(l)['state'],'cancelled')
