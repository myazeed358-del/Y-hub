"""Native local Auth/PostgREST checks for the service-only live authority receipt."""
import base64, datetime, hashlib, hmac, json, time, unittest, uuid
from pathlib import Path
from runtime import Stack

class LectureAuthorityHTTP(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.stack=Stack(Path.cwd());cls.addClassCleanup(cls.stack.close);cls.stack.start();cls.users={}
  for name,role in [('old','instructor'),('new','instructor'),('student','student'),('owner','super_admin')]:
   status,data=cls.stack.request('auth','/signup',{'email':f'{uuid.uuid4()}@live.invalid','password':'Local-test-password-123!','data':{'full_name_ar':'اختبار محاضرة','full_name_en':'Lecture Test','major':'mathematics'}})
   if status!=200:raise AssertionError('Local signup failed')
   cls.users[name]=(data['user']['id'],data['access_token'])
   if role!='student':cls.stack.sql(f"UPDATE public.users SET role='{role}' WHERE id='{data['user']['id']}'")
  def b64(value):return base64.urlsafe_b64encode(value).rstrip(b'=')
  payload=b64(b'{"alg":"HS256","typ":"JWT"}')+b'.'+b64(json.dumps({'role':'service_role','exp':int(time.time())+3600}).encode())
  cls.service=(payload+b'.'+b64(hmac.new(cls.stack.secret.encode(),payload,hashlib.sha256).digest())).decode()
 def fixture(self):
  cid=str(uuid.uuid4());old=self.users['old'][0];student=self.users['student'][0]
  self.stack.sql(f"INSERT INTO public.courses(id,instructor_id,title) VALUES('{cid}','{old}','Live authority');INSERT INTO public.course_enrollments(course_id,student_id) VALUES('{cid}','{student}')")
  now=datetime.datetime.now(datetime.timezone.utc)
  status,lid=self.stack.request('rest','/rpc/schedule_online_lecture',{'p_course':cid,'p_title':'Live','p_start':now.isoformat(),'p_end':(now+datetime.timedelta(hours=1)).isoformat()},self.users['old'][1])
  self.assertEqual(status,200);return cid,lid
 def authority(self,lid,name):
  status,data=self.stack.request('rest','/rpc/lecture_participant_authority',{'p_lecture':lid,'p_user':self.users[name][0]},self.service)
  self.assertEqual(status,200);return data
 def test_reassignment_changes_receipt_and_old_token_admission(self):
  cid,lid=self.fixture()
  self.assertTrue(self.authority(lid,'old')['moderator'])
  self.stack.sql(f"UPDATE public.courses SET instructor_id='{self.users['new'][0]}' WHERE id='{cid}'")
  self.assertFalse(self.authority(lid,'old')['allowed']);self.assertTrue(self.authority(lid,'new')['moderator']);self.assertTrue(self.authority(lid,'student')['allowed'])
  status,_=self.stack.request('rest','/rpc/lecture_join_permission',{'p_lecture':lid},self.users['old'][1]);self.assertEqual(status,403)
  status,gate=self.stack.request('rest','/rpc/lecture_join_permission',{'p_lecture':lid},self.users['new'][1]);self.assertEqual(status,200);self.assertTrue(gate['moderator'])
 def test_browser_roles_cannot_query_service_receipts(self):
  _,lid=self.fixture()
  for token in [None]+[u[1] for u in self.users.values()]:
   status,_=self.stack.request('rest','/rpc/lecture_participant_authority',{'p_lecture':lid,'p_user':self.users['old'][0]},token)
   self.assertIn(status,(401,403))
 def test_demoted_host_keeps_enrolled_media_access_but_loses_moderation(self):
  cid,lid=self.fixture();old=self.users['old'][0]
  try:
   self.stack.sql(f"UPDATE public.users SET role='student' WHERE id='{old}';INSERT INTO public.course_enrollments(course_id,student_id) VALUES('{cid}','{old}')")
   gate=self.authority(lid,'old');self.assertTrue(gate['allowed']);self.assertFalse(gate['moderator'])
  finally:self.stack.sql(f"UPDATE public.users SET role='instructor' WHERE id='{old}'")
 def test_explicit_end_revokes_existing_tokens_and_denies_unrelated_callers(self):
  cid,lid=self.fixture()
  for name in ['student','new']:
   status,_=self.stack.request('rest','/rpc/end_online_lecture',{'p_lecture':lid},self.users[name][1]);self.assertEqual(status,403)
  status,data=self.stack.request('rest','/rpc/end_online_lecture',{'p_lecture':lid},self.users['old'][1]);self.assertEqual(status,200);self.assertTrue(data['closed'])
  for name in ['old','student','owner']:
   status,_=self.stack.request('rest','/rpc/lecture_join_permission',{'p_lecture':lid},self.users[name][1]);self.assertEqual(status,403)
 def test_host_observations_are_service_only_and_persist_deadline(self):
  _,lid=self.fixture()
  def observe(ids):
   status,ticket=self.stack.request('rest','/rpc/begin_lecture_observation',{'p_lecture':lid},self.service);self.assertEqual(status,200)
   status,result=self.stack.request('rest','/rpc/observe_lecture_hosts',{'p_lecture':lid,'p_revision':ticket['revision'],'p_present':ids},self.service);self.assertEqual(status,200);return result
  observe([self.users['old'][0]])
  missing=observe([self.users['student'][0]]);self.assertIsNotNone(missing['grace_until']);self.assertFalse(missing['closed'])
  self.assertEqual(observe([])['grace_until'],missing['grace_until'])
  for name in self.users:
   status,_=self.stack.request('rest','/rpc/begin_lecture_observation',{'p_lecture':lid},self.users[name][1]);self.assertEqual(status,403)
  self.stack.sql(f"UPDATE yhub_live_private.room_lifecycle SET absent_since=clock_timestamp()-interval '6 minutes' WHERE lecture_id='{lid}'")
  self.assertTrue(observe([])['closed'])
