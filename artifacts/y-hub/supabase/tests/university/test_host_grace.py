import json,unittest
from support import run,value,I,A,S,O
from test_lectures import setup_session,permission

def rpc(sql):return json.loads(value('SET LOCAL ROLE service_role; SELECT '+sql))
def begin(l):return rpc(f"public.begin_lecture_observation('{l}')")
def observe(l,present,revision=None):
 ticket=begin(l) if revision is None else {'revision':revision}
 ids='ARRAY['+','.join("'"+p+"'::uuid" for p in present)+']::uuid[]'
 return rpc(f"public.observe_lecture_hosts('{l}',{ticket['revision']},{ids})")
class HostGrace(unittest.TestCase):
 def test_explicit_end_is_current_manager_only_durable_and_idempotent(self):
  c,l,u,_=setup_session()
  for actor in [u,O]:self.assertNotEqual(run(f"SELECT public.end_online_lecture('{l}')",actor,False).returncode,0)
  result=json.loads(value(f"SELECT public.end_online_lecture('{l}')",I));self.assertTrue(result['closed'])
  for actor in [I,u,A,S]:
   with self.assertRaises(AssertionError):permission(l,actor)
  value(f"SELECT public.end_online_lecture('{l}')",I)
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{l}' AND actions=ARRAY['lecture_ended']"),'1')
  self.assertEqual(value(f"SELECT count(*) FROM public.course_enrollments WHERE course_id='{c}' AND student_id='{u}'"),'1')
 def test_host_absence_starts_only_after_observed_host_and_survives_new_tickets(self):
  _,l,u,_=setup_session()
  self.assertIsNone(observe(l,[u])['grace_until'])
  observe(l,[I,u]);first=observe(l,[u]);self.assertIsNotNone(first['grace_until'])
  self.assertEqual(observe(l,[u])['grace_until'],first['grace_until']);self.assertFalse(observe(l,[u])['closed'])
  self.assertIsNone(observe(l,[A,u])['grace_until'])
 def test_expired_grace_closes_and_cannot_be_reopened(self):
  _,l,u,_=setup_session();observe(l,[I,u]);observe(l,[u])
  run(f"UPDATE yhub_live_private.room_lifecycle SET absent_since=clock_timestamp()-interval '5 minutes' WHERE lecture_id='{l}'")
  self.assertTrue(observe(l,[u])['closed']);self.assertTrue(observe(l,[I,A])['closed'])
  self.assertEqual(value(f"SELECT actor_role FROM public.audit_events WHERE entity_id='{l}' AND actions=ARRAY['lecture_ended']"),'system')
  with self.assertRaises(AssertionError):permission(l,u)
 def test_stale_and_duplicate_observations_cannot_override_current_host(self):
  _,l,u,_=setup_session();observe(l,[I]);old=begin(l);new=begin(l)
  observe(l,[I],new['revision']);self.assertTrue(observe(l,[],old['revision'])['stale']);self.assertTrue(observe(l,[],new['revision'])['stale'])
  self.assertEqual(value(f"SELECT absent_since IS NULL FROM yhub_live_private.room_lifecycle WHERE lecture_id='{l}'"),'t')
 def test_reassigned_old_host_does_not_reset_grace_but_current_host_does(self):
  c,l,u,_=setup_session();observe(l,[I]);run(f"UPDATE public.courses SET instructor_id='{O}' WHERE id='{c}'")
  self.assertIsNotNone(observe(l,[I,u])['grace_until']);self.assertIsNone(observe(l,[O,u])['grace_until'])
  self.assertNotEqual(run(f"SELECT public.end_online_lecture('{l}')",I,False).returncode,0)
 def test_browser_cannot_fake_observations_or_modify_private_state(self):
  _,l,u,_=setup_session();begin(l)
  for actor in [I,u,A,S]:
   for sql in [f"SELECT public.begin_lecture_observation('{l}')",f"SELECT public.observe_lecture_hosts('{l}',1,'{{}}')",'SELECT * FROM yhub_live_private.room_lifecycle']:
    self.assertNotEqual(run(sql,actor,False).returncode,0)
 def test_audit_failure_rolls_back_closure(self):
  _,l,u,_=setup_session()
  result=run(f"CREATE FUNCTION pg_temp.fail_close() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic closure audit failure'; END $$; CREATE TRIGGER fail_close BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_close(); SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='{I}'; SELECT public.end_online_lecture('{l}')",check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic closure audit failure',result.stderr);permission(l,u)
 def test_watch_batch_continues_known_hosts_even_after_provider_room_disappears(self):
  _,l,_,_=setup_session();observe(l,[I])
  batch=rpc('public.begin_lecture_watch_batch()');ticket=next(t for t in batch if t['room']=='yhub-lecture-'+l)
  self.assertIsNotNone(observe(l,[],ticket['revision'])['grace_until'])
  value(f"SELECT public.end_online_lecture('{l}')",I)
  self.assertNotIn('yhub-lecture-'+l,[t['room'] for t in rpc('public.begin_lecture_watch_batch()')])
