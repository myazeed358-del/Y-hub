import json,unittest
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_lectures import setup_session
from test_recording_catalog import recording,allowed,policy,catalog,service

def trash(r,deleted=True,revision=1,actor=I):
 return json.loads(value(f"SELECT public.set_lecture_recording_trash('{r}',{str(deleted).lower()},{revision})",actor))
class RecordingTrash(unittest.TestCase):
 def test_delete_revokes_every_role_and_restore_is_private(self):
  c,l,u,_=setup_session();r=recording(l);policy(r,download=True)
  before=value(f"SELECT expires_at FROM yhub_live_private.recordings WHERE id='{r}'")
  trash(r,revision=2)
  for actor in [u,I,A,S]:self.assertFalse(allowed(r,actor));self.assertFalse(allowed(r,actor,True))
  self.assertEqual(catalog(c,u)['recordings'],[])
  row=catalog(c)['recordings'][0];self.assertTrue(row['can_restore']);self.assertIsNotNone(row['deleted_at'])
  trash(r,False,3);self.assertTrue(allowed(r,I));self.assertFalse(allowed(r,u));self.assertFalse(allowed(r,I,True))
  self.assertEqual(value(f"SELECT expires_at FROM yhub_live_private.recordings WHERE id='{r}'"),before)
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{r}' AND actions && ARRAY['recording_trashed','recording_restored']"),'2')
 def test_deadline_is_seven_days_and_repeat_delete_does_not_renew(self):
  c,l,u,_=setup_session();r=recording(l);first=trash(r);self.assertEqual(trash(r,revision=2),first)
  self.assertEqual(value(f"SELECT extract(epoch FROM least(expires_at,deleted_at+interval '168 hours')-deleted_at) FROM yhub_live_private.recordings WHERE id='{r}'"),'604800.000000')
  run(f"UPDATE yhub_live_private.recordings SET deleted_at=clock_timestamp()-interval '7 days' WHERE id='{r}'")
  self.assertFalse(catalog(c)['recordings'][0]['can_restore'])
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_trash('{r}',false,2)",I,False).returncode,0)
 def test_original_expiry_wins_over_trash_window(self):
  c,l,u,_=setup_session();r=recording(l)
  run(f"UPDATE yhub_live_private.recordings SET semester_ends_at=clock_timestamp()-interval '30 days',expires_at=clock_timestamp()+interval '1 hour' WHERE id='{r}'")
  trash(r);row=catalog(c)['recordings'][0];self.assertEqual(row['restore_until'],row['expires_at'])
  run(f"UPDATE yhub_live_private.recordings SET expires_at=clock_timestamp() WHERE id='{r}'")
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_trash('{r}',false,2)",I,False).returncode,0)
 def test_current_assignment_and_student_denial(self):
  c,l,u,_=setup_session();r=recording(l)
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_trash('{r}',true,1)",u,False).returncode,0)
  trash(r);run(f"UPDATE public.courses SET instructor_id='{O}' WHERE id='{c}'")
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_trash('{r}',false,2)",I,False).returncode,0)
  trash(r,False,2,O)
 def test_stale_writers_and_invalid_requests(self):
  c,l,u,_=setup_session();r=recording(l)
  with ThreadPoolExecutor(max_workers=2) as pool:
   results=list(pool.map(lambda _:run(f"SELECT public.set_lecture_recording_trash('{r}',true,1)",I,False),range(2)))
  self.assertEqual(sum(x.returncode==0 for x in results),1)
  for args in ['false,1','NULL,2','false,NULL']:
   self.assertNotEqual(run(f"SELECT public.set_lecture_recording_trash('{r}',{args})",I,False).returncode,0)
 def test_deleted_rows_cannot_be_shared_or_finalized(self):
  c,l,u,_=setup_session();r=recording(l,False);trash(r,revision=0)
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role; SELECT public.finish_lecture_recording('{r}','ready',1)",check=False).returncode,0)
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',true,false,1)",I,False).returncode,0)
  trash(r,False,1);service(f"public.finish_lecture_recording('{r}','ready',2)")
 def test_audit_failure_rolls_back_deletion(self):
  c,l,u,_=setup_session();r=recording(l);policy(r)
  result=run(f"CREATE FUNCTION pg_temp.fail_trash_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic trash audit failure'; END $$; CREATE TRIGGER fail_trash_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_trash_audit(); SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='{I}'; SELECT public.set_lecture_recording_trash('{r}',true,2)",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic trash audit failure',result.stderr);self.assertTrue(allowed(r,u));self.assertIsNone(catalog(c)['recordings'][0]['deleted_at'])
