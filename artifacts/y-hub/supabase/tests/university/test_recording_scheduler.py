import unittest
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_recording_catalog import service

def claim():return service("coalesce(public.claim_recording_reconciliation_batch(),'null'::jsonb)")
def finish(t,failed=False):return service(f"public.finish_recording_reconciliation_batch('{t['token']}',{'true' if failed else 'false'})")
class RecordingScheduler(unittest.TestCase):
 def setUp(self):run("UPDATE yhub_live_private.recording_scheduler SET cursor_id=NULL,pending_cursor=NULL,token=NULL,lease_until=NULL,next_run_at=clock_timestamp()")
 def test_concurrent_claims_have_one_winner(self):
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:claim(),range(2)))
  self.assertEqual(sum(r is not None for r in results),1);self.assertIsNone(claim())
 def test_expired_lease_preserves_cursor_and_rejects_old_token(self):
  t=claim();run("UPDATE yhub_live_private.recording_scheduler SET lease_until=clock_timestamp()-interval '1 second'");new=claim();self.assertEqual(t['after'],new['after']);self.assertNotEqual(t['token'],new['token'])
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.finish_recording_reconciliation_batch('{t['token']}',false)",check=False).returncode,0);finish(new)
 def test_checkpoint_uses_server_owned_cursor_and_rejects_replay(self):
  t=claim();expected=t['ids'][-1] if len(t['ids'])==5 else None;finish(t)
  self.assertEqual(value("SELECT coalesce(cursor_id::text,'none') FROM yhub_live_private.recording_scheduler"),expected or 'none');self.assertIsNone(claim())
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.finish_recording_reconciliation_batch('{t['token']}',false)",check=False).returncode,0)
 def test_failure_backoff_and_expired_completion(self):
  t=claim();finish(t,True);self.assertEqual(value("SELECT next_run_at>clock_timestamp()+interval '50 seconds' FROM yhub_live_private.recording_scheduler"),'t')
  self.setUp();t=claim();run("UPDATE yhub_live_private.recording_scheduler SET lease_until=clock_timestamp()-interval '1 second'")
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role;SELECT public.finish_recording_reconciliation_batch('{t['token']}',false)",check=False).returncode,0)
 def test_browser_roles_and_direct_table_access_denied(self):
  for actor in [I,A,S,O]:
   self.assertNotEqual(run('SELECT public.claim_recording_reconciliation_batch()',actor,False).returncode,0)
   self.assertNotEqual(run("SELECT public.finish_recording_reconciliation_batch(gen_random_uuid(),false)",actor,False).returncode,0)
  self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT * FROM yhub_live_private.recording_scheduler',check=False).returncode,0)
