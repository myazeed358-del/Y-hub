import unittest,uuid
from support import run,value,I,A,S,O
from test_lectures import setup_session
from test_recording_commands import reserve,claim,ack,stop,latest
from test_recording_catalog import service

def snapshot(j):return service(f"coalesce(public.recording_reconciliation_snapshot('{j['id']}'),'null'::jsonb)")
def reconcile(j,state='active',provider='EG_reconciled'):
 return service(f"public.reconcile_recording_job('{j['id']}',{j['revision']},'{provider}','{state}')")
class RecordingReconciliation(unittest.TestCase):
 def test_unknown_start_recovers_identity_and_stale_dispatch_ack_fails(self):
  c,l,u,_=setup_session();j=reserve(l);t=claim(j);s=snapshot(j);provider='EG_'+uuid.uuid4().hex
  recovered=reconcile(s,provider=provider);self.assertEqual(recovered['state'],'submitted');self.assertNotIn('provider_id',recovered)
  self.assertEqual(snapshot(j)['provider_id'],provider)
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.complete_recording_command('{j['id']}','{t['token']}','{provider}','active')",check=False).returncode,0)
 def test_queued_and_terminal_jobs_are_not_reconciled(self):
  c,l,u,_=setup_session();j=reserve(l);self.assertIsNone(snapshot(j));stop(j);self.assertIsNone(snapshot(j))
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.reconcile_recording_job('{j['id']}',1,'EG_test','active')",check=False).returncode,0)
 def test_stale_observations_cannot_overwrite_stop_request(self):
  c,l,u,_=setup_session();active=ack(claim(reserve(l)));s=snapshot(active);stop(active)
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.reconcile_recording_job('{s['id']}',{s['revision']},'{s['provider_id']}','complete')",check=False).returncode,0)
  self.assertEqual(latest(l)['state'],'stop_queued')
 def test_terminal_observation_releases_job_only_once(self):
  c,l,u,_=setup_session();j=ack(claim(reserve(l)));s=snapshot(j);done=reconcile(s,'complete',s['provider_id']);self.assertEqual(done['state'],'finished');self.assertIsNone(snapshot(j));self.assertNotEqual(reserve(l)['id'],j['id'])
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.reconcile_recording_job('{s['id']}',{s['revision']},'{s['provider_id']}','active')",check=False).returncode,0)
 def test_browser_roles_cannot_observe_or_reconcile(self):
  c,l,u,_=setup_session();j=reserve(l);claim(j)
  for actor in [u,I,A,S,O]:
   for sql in [f"public.recording_reconciliation_snapshot('{j['id']}')",f"public.reconcile_recording_job('{j['id']}',1,'EG_test','active')"]:
    self.assertNotEqual(run('SELECT '+sql,actor,False).returncode,0)
 def test_invalid_identity_or_unknown_result_preserves_reservation(self):
  c,l,u,_=setup_session();j=ack(claim(reserve(l)));s=snapshot(j)
  for provider,state in [('EG_foreign','active'),(s['provider_id'],'unknown')]:
   self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.reconcile_recording_job('{s['id']}',{s['revision']},'{provider}','{state}')",check=False).returncode,0)
  self.assertEqual(snapshot(j),s)
 def test_audit_failure_rolls_back_reconciliation(self):
  c,l,u,_=setup_session();j=reserve(l);claim(j);s=snapshot(j)
  result=run(f"CREATE FUNCTION pg_temp.fail_reconcile_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic reconcile audit failure'; END $$; CREATE TRIGGER fail_reconcile_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_reconcile_audit();SET LOCAL ROLE service_role;SELECT public.reconcile_recording_job('{j['id']}',{s['revision']},'EG_test','active')",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic reconcile audit failure',result.stderr);self.assertEqual(snapshot(j),s)
