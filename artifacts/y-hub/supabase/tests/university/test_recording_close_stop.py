import unittest
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_lectures import setup_session
from test_recording_commands import reserve,claim,ack
from test_recording_catalog import service
from test_recording_reconciliation import snapshot,reconcile

def auto(j):return service(f"coalesce(public.claim_closed_recording_stop('{j['id']}',{j['revision']}),'null'::jsonb)")
class RecordingCloseStop(unittest.TestCase):
 def test_open_lecture_is_not_stopped_and_closure_is_one_shot(self):
  c,l,u,_=setup_session();j=ack(claim(reserve(l)));self.assertIsNone(auto(j));value(f"SELECT public.end_online_lecture('{l}')",I);t=auto(j);self.assertIsNotNone(t)
  uncertain=ack(t,'unknown');s=snapshot(j);recovered=reconcile(s,'active',s['provider_id']);self.assertIsNone(auto(recovered))
 def test_cancellation_expiry_and_deletion_each_allow_stop(self):
  for reason in ['cancel','expire','delete']:
   c,l,u,_=setup_session();j=ack(claim(reserve(l)))
   sql=f"UPDATE public.academic_lectures SET cancelled=true WHERE id='{l}'" if reason=='cancel' else f"UPDATE public.academic_lectures SET starts_at=clock_timestamp()-interval '2 hours',ends_at=clock_timestamp()-interval '1 hour' WHERE id='{l}'" if reason=='expire' else f"DELETE FROM public.academic_lectures WHERE id='{l}'"
   run(sql);self.assertIsNotNone(auto(j))
 def test_concurrent_claims_have_one_winner(self):
  c,l,u,_=setup_session();j=ack(claim(reserve(l)));value(f"SELECT public.end_online_lecture('{l}')",I)
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:run(f"SET LOCAL ROLE service_role;SELECT public.claim_closed_recording_stop('{j['id']}',{j['revision']})",check=False),range(2)))
  self.assertEqual(sum(r.returncode==0 for r in results),1)
 def test_unknown_identity_and_ending_do_not_dispatch(self):
  c,l,u,_=setup_session();j=ack(claim(reserve(l)),'unknown');value(f"SELECT public.end_online_lecture('{l}')",I);self.assertIsNone(auto(j))
  c,l,u,_=setup_session();j=ack(claim(reserve(l)),'ending');value(f"SELECT public.end_online_lecture('{l}')",I);self.assertIsNone(auto(j))
 def test_browser_roles_denied_and_audit_failure_rolls_back_claim(self):
  c,l,u,_=setup_session();j=ack(claim(reserve(l)));value(f"SELECT public.end_online_lecture('{l}')",I)
  for actor in [u,I,A,S,O]:self.assertNotEqual(run(f"SELECT public.claim_closed_recording_stop('{j['id']}',{j['revision']})",actor,False).returncode,0)
  result=run(f"CREATE FUNCTION pg_temp.fail_close_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic close audit failure'; END $$; CREATE TRIGGER fail_close_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_close_audit();SET LOCAL ROLE service_role;SELECT public.claim_closed_recording_stop('{j['id']}',{j['revision']})",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic close audit failure',result.stderr);self.assertIsNotNone(auto(j))
