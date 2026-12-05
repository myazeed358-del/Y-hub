import json,unittest
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S
from test_lectures import setup_session
from test_recording_catalog import recording,service,catalog,allowed
from test_recording_trash import trash

def call(sql,check=True):return run('SET LOCAL ROLE service_role; SELECT '+sql,check=check)
def failed():
 c,l,u,_=setup_session();r=recording(l,False);service(f"public.finish_lecture_recording('{r}','failed',0)");return c,r,u
def verify(r,recoverable=True):call(f"public.verify_recording_retry('{r}',1,{str(recoverable).lower()})")
def due(r):run(f"UPDATE yhub_live_private.recordings SET retry_after=clock_timestamp()-interval '1 second' WHERE id='{r}'")
def claim(r):
 due(r);return next(x for x in service('public.claim_recording_retries(20)') if x['id']==r)
def complete(t,ready=False,recoverable=True,check=True):return call(f"public.complete_recording_retry('{t['id']}','{t['token']}',{t['revision']},{str(ready).lower()},{str(recoverable).lower()})",check)
class RecordingRetries(unittest.TestCase):
 def test_verification_and_delay_required_before_claim(self):
  c,r,u=failed();self.assertIsNone(catalog(c)['recordings'][0]['retry_after']);self.assertIs(catalog(c)['recordings'][0]['retry_needs_attention'],False);verify(r)
  self.assertNotIn(r,[x['id'] for x in service('public.claim_recording_retries(20)')]);t=claim(r)
  self.assertEqual(t['attempt'],1);self.assertFalse(allowed(r,I));complete(t,True)
  self.assertTrue(allowed(r,I));self.assertFalse(allowed(r,u));self.assertEqual(catalog(c)['recordings'][0]['state'],'ready')
 def test_nonrecoverable_has_no_retry_and_needs_intervention(self):
  c,r,u=failed();verify(r,False);due(r)
  self.assertNotIn(r,[x['id'] for x in service('public.claim_recording_retries(20)')]);self.assertTrue(catalog(c)['recordings'][0]['retry_needs_attention'])
 def test_three_failures_stop_and_delays_increase(self):
  c,r,u=failed();verify(r)
  for attempt in range(1,4):
   t=claim(r);self.assertEqual(t['attempt'],attempt);complete(t)
   row=catalog(c)['recordings'][0];self.assertEqual(row['retry_attempts'],attempt)
   if attempt<3:
    seconds=float(value(f"SELECT extract(epoch FROM retry_after-clock_timestamp()) FROM yhub_live_private.recordings WHERE id='{r}'"));self.assertGreater(seconds,290 if attempt==1 else 890)
   else:self.assertIsNone(row['retry_after']);self.assertTrue(row['retry_needs_attention'])
  self.assertNotEqual(call(f"public.verify_recording_retry('{r}',8,true)",False).returncode,0)
 def test_expired_lease_is_reclaimed_and_old_receipt_rejected(self):
  c,r,u=failed();verify(r);old=claim(r)
  run(f"UPDATE yhub_live_private.recordings SET retry_lease_until=clock_timestamp()-interval '1 second' WHERE id='{r}'")
  new=next(t for t in service('public.claim_recording_retries(20)') if t['id']==r);self.assertNotEqual(old['token'],new['token']);self.assertEqual(new['attempt'],2)
  self.assertNotEqual(complete(old,True,check=False).returncode,0);complete(new,True)
  self.assertNotEqual(complete(new,True,check=False).returncode,0)
 def test_last_abandoned_lease_becomes_failed_not_infinite_processing(self):
  c,r,u=failed();verify(r)
  t=claim(r)
  for i in range(3):
   run(f"UPDATE yhub_live_private.recordings SET retry_lease_until=clock_timestamp()-interval '1 second' WHERE id='{r}'")
   service('public.claim_recording_retries(20)')
  row=catalog(c)['recordings'][0];self.assertEqual(row['state'],'failed');self.assertEqual(row['retry_attempts'],3);self.assertTrue(row['retry_needs_attention'])
 def test_concurrent_workers_never_claim_same_ticket(self):
  c,r,u=failed();verify(r);due(r)
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:service('public.claim_recording_retries(20)'),range(2)))
  self.assertEqual(sum(t['id']==r for batch in results for t in batch),1)
 def test_trash_expiry_and_restore_fence_old_worker(self):
  c,r,u=failed();verify(r);t=claim(r);trash(r,revision=t['revision'])
  self.assertNotEqual(complete(t,True,check=False).returncode,0);trash(r,False,t['revision']+1)
  self.assertNotEqual(complete(t,True,check=False).returncode,0)
  run(f"UPDATE yhub_live_private.recordings SET semester_ends_at=clock_timestamp()-interval '31 days',expires_at=clock_timestamp(),retry_lease_until=clock_timestamp()-interval '1 second' WHERE id='{r}'")
  self.assertNotIn(r,[x['id'] for x in service('public.claim_recording_retries(20)')])
 def test_browser_roles_and_legacy_completion_cannot_bypass_receipts(self):
  c,r,u=failed();verify(r);t=claim(r)
  for actor in [u,I,A,S]:
   for sql in [f"SELECT public.verify_recording_retry('{r}',1,true)",'SELECT public.claim_recording_retries(1)',f"SELECT public.complete_recording_retry('{r}','{t['token']}',{t['revision']},true,true)"]:
    self.assertNotEqual(run(sql,actor,False).returncode,0)
  self.assertNotEqual(call(f"public.finish_lecture_recording('{r}','ready',{t['revision']})",False).returncode,0)
  self.assertNotIn('retry_token',catalog(c)['recordings'][0])
 def test_audit_failure_rolls_back_claim(self):
  c,r,u=failed();verify(r);due(r)
  result=run("CREATE FUNCTION pg_temp.fail_retry_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic retry audit failure'; END $$; CREATE TRIGGER fail_retry_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_retry_audit(); SET LOCAL ROLE service_role; SELECT public.claim_recording_retries(20)",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic retry audit failure',result.stderr);self.assertEqual(catalog(c)['recordings'][0]['retry_attempts'],0)
