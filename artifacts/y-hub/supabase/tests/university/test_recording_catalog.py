import datetime,json,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_lectures import setup_session

def service(sql):
 out=value('SET LOCAL ROLE service_role; SELECT '+sql)
 return out=='t' if out in ('t','f') else json.loads(out)
def term_end():return (datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=90)).isoformat()
def recording(l,ready=True):
 rid=str(uuid.uuid4());service(f"public.register_lecture_recording('{rid}','{l}','{term_end()}')")
 if ready:service(f"public.finish_lecture_recording('{rid}','ready',0)")
 return rid

def allowed(r,u,download=False):return service(f"public.lecture_recording_allowed('{r}','{u}',{str(download).lower()})")
def policy(r,view=True,download=False,revision=1,actor=I):return json.loads(value(f"SELECT public.set_lecture_recording_policy('{r}',{str(view).lower()},{str(download).lower()},{revision})",actor))
def catalog(c,actor=I):return json.loads(value(f"SELECT public.list_lecture_recordings('{c}')",actor))
class RecordingCatalog(unittest.TestCase):
 def test_default_private_no_download_and_term_plus_thirty_days(self):
  c,l,u,_=setup_session();r=recording(l)
  self.assertFalse(allowed(r,u));self.assertFalse(allowed(r,I,True));self.assertTrue(allowed(r,I))
  row=catalog(c)['recordings'][0];self.assertFalse(row['view_enabled']);self.assertFalse(row['download_enabled'])
  self.assertNotIn('url',row);self.assertNotIn('object_key',row)
  self.assertEqual(value(f"SELECT extract(epoch FROM expires_at-semester_ends_at) FROM yhub_live_private.recordings WHERE id='{r}'"),'2592000.000000')
  self.assertEqual(catalog(c,u)['recordings'],[])
 def test_view_and_download_have_distinct_current_enrollment_gates(self):
  c,l,u,_=setup_session();r=recording(l);policy(r)
  self.assertTrue(allowed(r,u));self.assertFalse(allowed(r,u,True));self.assertEqual(len(catalog(c,u)['recordings']),1)
  policy(r,download=True,revision=2);self.assertTrue(allowed(r,u,True))
  run(f"UPDATE public.course_enrollments SET status='dropped' WHERE course_id='{c}' AND student_id='{u}'")
  self.assertFalse(allowed(r,u));self.assertFalse(allowed(r,u,True))
  self.assertNotEqual(run(f"SELECT public.list_lecture_recordings('{c}')",u,False).returncode,0)
 def test_reassignment_transfers_management_without_copying_ownership(self):
  c,l,u,_=setup_session();r=recording(l);run(f"UPDATE public.courses SET instructor_id='{O}' WHERE id='{c}'")
  self.assertFalse(allowed(r,I));self.assertTrue(allowed(r,O));self.assertTrue(catalog(c,O)['can_manage'])
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',true,false,1)",I,False).returncode,0)
  policy(r,actor=O);self.assertTrue(allowed(r,u))
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{c}' AND new_values->>'instructor_id'='{O}'"),'1')
 def test_expiry_denies_everyone_and_policy_cannot_extend_it(self):
  c,l,u,_=setup_session();r=recording(l);policy(r,download=True)
  run(f"UPDATE yhub_live_private.recordings SET semester_ends_at=clock_timestamp()-interval '31 days',expires_at=clock_timestamp() WHERE id='{r}'")
  for actor in [u,I,A,S]:self.assertFalse(allowed(r,actor));self.assertFalse(allowed(r,actor,True))
  self.assertTrue(catalog(c)['recordings'][0]['expired']);self.assertEqual(catalog(c,u)['recordings'],[])
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',true,true,2)",I,False).returncode,0)
 def test_closed_live_room_does_not_remove_historical_recording_access(self):
  c,l,u,_=setup_session();r=recording(l);policy(r);value(f"SELECT public.end_online_lecture('{l}')",I)
  self.assertTrue(allowed(r,u));self.assertEqual(len(catalog(c,u)['recordings']),1)
 def test_browser_roles_cannot_register_finalize_or_call_delivery_gate(self):
  c,l,u,_=setup_session();r=recording(l)
  for actor in [u,I,A,S]:
   for sql in [f"SELECT public.register_lecture_recording('{uuid.uuid4()}','{l}','{term_end()}')",f"SELECT public.finish_lecture_recording('{r}','ready',1)",f"SELECT public.lecture_recording_allowed('{r}','{u}',false)",'SELECT * FROM yhub_live_private.recordings']:
    self.assertNotEqual(run(sql,actor,False).returncode,0)
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',true,false,1)",u,False).returncode,0)
 def test_idempotent_registration_and_conflicting_term_are_safe(self):
  c,l,u,_=setup_session();r=str(uuid.uuid4());end=term_end()
  a=service(f"public.register_lecture_recording('{r}','{l}','{end}')");b=service(f"public.register_lecture_recording('{r}','{l}','{end}')");self.assertEqual(a,b)
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role; SELECT public.register_lecture_recording('{r}','{l}','{end}'::timestamptz+interval '1 day')",check=False).returncode,0)
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{r}' AND actions=ARRAY['recording_registered']"),'1')
 def test_processing_and_failed_records_never_grant_viewing(self):
  c,l,u,_=setup_session();r=recording(l,False)
  self.assertFalse(allowed(r,I));self.assertFalse(allowed(r,u));self.assertEqual(catalog(c)['recordings'][0]['state'],'processing')
  self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',true,false,0)",I,False).returncode,0)
  service(f"public.finish_lecture_recording('{r}','failed',0)");self.assertFalse(allowed(r,I))
  self.assertNotEqual(run(f"SET LOCAL ROLE service_role; SELECT public.finish_lecture_recording('{r}','ready',1)",check=False).returncode,0)
 def test_stale_and_invalid_policy_leave_state_unchanged(self):
  c,l,u,_=setup_session();r=recording(l);policy(r)
  for args in ['false,true,2','true,false,1','NULL,false,2']:
   self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',{args})",I,False).returncode,0)
  self.assertEqual(catalog(c)['recordings'][0]['revision'],2)
 def test_concurrent_policy_writers_do_not_overwrite_each_other(self):
  c,l,u,_=setup_session();r=recording(l)
  with ThreadPoolExecutor(max_workers=2) as pool:
   results=list(pool.map(lambda download:run(f"SELECT public.set_lecture_recording_policy('{r}',true,{download},1)",I,False),['true','false']))
  self.assertEqual(sum(x.returncode==0 for x in results),1)
 def test_audit_failure_rolls_back_sharing(self):
  c,l,u,_=setup_session();r=recording(l)
  result=run(f"CREATE FUNCTION pg_temp.fail_recording_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic recording audit failure'; END $$; CREATE TRIGGER fail_recording_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_recording_audit(); SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='{I}'; SELECT public.set_lecture_recording_policy('{r}',true,false,1)",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic recording audit failure',result.stderr);self.assertFalse(allowed(r,u));self.assertEqual(catalog(c)['recordings'][0]['revision'],1)
 def test_academic_deletion_preserves_catalog_but_denies_delivery(self):
  c,l,u,_=setup_session();r=recording(l);policy(r);run(f"DELETE FROM public.courses WHERE id='{c}'",I)
  self.assertEqual(value(f"SELECT count(*) FROM yhub_live_private.recordings WHERE id='{r}'"),'1')
  for actor in [u,I,A,S]:self.assertFalse(allowed(r,actor))
 def test_current_role_overrides_stale_claims(self):
  c,l,u,_=setup_session();r=recording(l)
  try:
   run(f"UPDATE public.users SET role='student' WHERE id='{I}'")
   self.assertFalse(allowed(r,I));self.assertNotEqual(run(f"SELECT public.set_lecture_recording_policy('{r}',true,false,1)",I,False).returncode,0)
  finally:run(f"UPDATE public.users SET role='instructor' WHERE id='{I}'")
 def test_invalid_term_and_foreign_course_fail_closed(self):
  c,l,u,_=setup_session()
  for end in ['NULL',"'infinity'", "clock_timestamp()-interval '1 day'", "clock_timestamp()+interval '3 years'"]:
   self.assertNotEqual(run(f"SET LOCAL ROLE service_role; SELECT public.register_lecture_recording('{uuid.uuid4()}','{l}',{end})",check=False).returncode,0)
  self.assertNotEqual(run(f"SELECT public.list_lecture_recordings('{c}')",O,False).returncode,0)
 def test_bounded_keyset_pages_without_duplicate_rows(self):
  c,l,u,_=setup_session();end=term_end()
  sql=';'.join(f"SELECT public.register_lecture_recording('{uuid.uuid4()}','{l}','{end}')" for _ in range(28))
  run('SET LOCAL ROLE service_role;'+sql)
  page=catalog(c)['recordings'];self.assertEqual(len(page),26)
  last=page[-1];next_page=json.loads(value(f"SELECT public.list_lecture_recordings('{c}','{last['created_at']}','{last['id']}')",I))['recordings']
  self.assertEqual(len(next_page),2);self.assertFalse({x['id'] for x in page}&{x['id'] for x in next_page})
