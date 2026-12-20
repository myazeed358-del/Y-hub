"""Native local GoTrue/PostgREST catalog access, never a remote database."""
import datetime,unittest,uuid
import test_lecture_authority as fixtures

class RecordingCatalogHTTP(unittest.TestCase):
 def test_fixed_version_binding_is_service_only_fenced_and_not_published(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  t=self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'})
  provider='EG_'+uuid.uuid4().hex
  done=self.ok('service','complete_recording_command',{'p_id':j['id'],'p_token':t['token'],'p_provider_id':provider,'p_provider_state':'complete'})
  scope={'p_id':j['id'],'p_revision':done['revision']}
  self.ok('service','record_recording_output_observation',{**scope,'p_provider_id':provider,'p_object_key':j['id']+'.mp4','p_bytes':'9007199254740993','p_duration_ns':'1000000000','p_etag':'"source"','p_prefix_sha256':'a'*64})
  evidence=self.ok('service','recording_output_evidence',scope)
  self.ok('service','record_recording_media_verification',{**scope,'p_evidence':evidence,'p_profile':'mp4-h264-aac-v1','p_sha256':'b'*64,'p_duration_ns':'1000000000','p_frames':'10','p_width':640,'p_height':480,'p_audio_codec':None})
  verified=self.ok('service','recording_media_verification',scope)
  args={**scope,'p_evidence':evidence,'p_verification':verified,'p_object_id':str(uuid.uuid4()),'p_version_id':str(uuid.uuid4()),'p_etag':'"version-v1"'}
  self.assertIsNone(self.ok('service','recording_version_binding',scope))
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'record_recording_version_binding',args)[0],(401,403))
   self.assertIn(self.request(who,'recording_version_binding',scope)[0],(401,403))
   self.assertIn(self.request(who,'lecture_recording_delivery',{'p_recording':j['id'],'p_user':self.users['old'][0],'p_download':False})[0],(401,403))
  for change in [{'p_revision':done['revision']-1},{'p_verification':{**verified,'sha256':'c'*64}}]:
   self.assertEqual(self.request('service','record_recording_version_binding',{**args,**change})[0],409)
  bound=self.ok('service','record_recording_version_binding',args)
  self.assertEqual(bound['version_id'],args['p_version_id']);self.assertEqual(bound['bytes'],'9007199254740993')
  self.assertEqual(bound['object_key'],'verified/'+j['id']+'/'+'b'*64+'.mp4')
  self.assertEqual(self.ok('service','record_recording_version_binding',args),bound)
  self.assertEqual(self.ok('service','recording_version_binding',scope),bound)
  self.assertEqual(self.request('service','record_recording_version_binding',{**args,'p_version_id':str(uuid.uuid4())})[0],409)
  self.assertIsNone(self.ok('service','recording_version_binding',{**scope,'p_revision':done['revision']-1}))
  self.assertEqual(self.ok('old','latest_recording_job',{'p_lecture':l}),done)
  self.assertEqual(self.ok('old','list_lecture_recordings',{'p_course':c})['recordings'],[])
  target={'p_recording':j['id'],'p_user':self.users['old'][0],'p_download':False}
  self.assertIsNone(self.ok('service','lecture_recording_delivery',target))
  end=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=90)).isoformat()
  calendar={'p_course':c,'p_source':str(uuid.uuid4()),'p_starts_at':(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=7)).isoformat(),'p_ends_at':end}
  registration={'p_job':j['id'],'p_revision':done['revision']}
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'import_recording_section_calendar',calendar)[0],(401,403))
   self.assertIn(self.request(who,'register_bound_section_recording',registration)[0],(401,403))
  self.assertEqual(self.request('service','register_bound_section_recording',registration)[0],409)
  self.assertEqual(self.ok('service','import_recording_section_calendar',calendar)['source'],calendar['p_source'])
  receipt=self.ok('service','register_bound_section_recording',registration)
  self.assertEqual(receipt['state'],'processing')
  self.assertEqual(datetime.datetime.fromisoformat(receipt['expires_at']),datetime.datetime.fromisoformat(end)+datetime.timedelta(days=30))
  self.assertEqual(self.ok('service','register_bound_section_recording',registration),receipt)
  self.assertEqual(self.request('service','import_recording_section_calendar',{**calendar,'p_source':str(uuid.uuid4())})[0],409)
  self.assertIsNone(self.ok('service','lecture_recording_delivery',target))
  self.ok('service','finish_lecture_recording',{'p_id':j['id'],'p_state':'ready','p_revision':0})
  self.assertEqual(self.ok('service','lecture_recording_delivery',target),{**bound,'catalog_revision':1})
  student={**target,'p_user':self.users['student'][0]}
  self.assertIsNone(self.ok('service','lecture_recording_delivery',student))
  self.ok('old','set_lecture_recording_policy',{'p_id':j['id'],'p_view':True,'p_download':False,'p_revision':1})
  self.assertEqual(self.ok('service','lecture_recording_delivery',student)['catalog_revision'],2)
  self.assertIsNone(self.ok('service','lecture_recording_delivery',{**student,'p_download':True}))
  self.stack.sql(f"UPDATE public.course_enrollments SET status='dropped' WHERE course_id='{c}' AND student_id='{self.users['student'][0]}'")
  self.assertIsNone(self.ok('service','lecture_recording_delivery',student))


 def test_media_verification_receipt_is_service_only_scoped_and_not_ready(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  t=self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'});provider='EG_'+uuid.uuid4().hex
  done=self.ok('service','complete_recording_command',{'p_id':j['id'],'p_token':t['token'],'p_provider_id':provider,'p_provider_state':'complete'})
  reader={'p_id':j['id'],'p_revision':done['revision']}
  self.ok('service','record_recording_output_observation',{**reader,'p_provider_id':provider,'p_object_key':j['id']+'.mp4','p_bytes':'9007199254740993','p_duration_ns':'9007199254740993','p_etag':'"v1"','p_prefix_sha256':'a'*64})
  e=self.ok('service','recording_output_evidence',reader)
  args={**reader,'p_evidence':e,'p_profile':'mp4-h264-aac-v1','p_sha256':'b'*64,'p_duration_ns':'9007199254740993','p_frames':'300','p_width':1280,'p_height':720,'p_audio_codec':'aac'}
  self.assertIsNone(self.ok('service','recording_media_verification',reader))
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'record_recording_media_verification',args)[0],(401,403))
   self.assertIn(self.request(who,'recording_media_verification',reader)[0],(401,403))
  for change in [{'p_revision':done['revision']-1},{'p_evidence':{**e,'etag':'"other"'}}]:
   self.assertEqual(self.request('service','record_recording_media_verification',{**args,**change})[0],409)
  receipt=self.ok('service','record_recording_media_verification',args)
  self.assertEqual(receipt,{'id':j['id'],'revision':done['revision'],'profile':'mp4-h264-aac-v1','sha256':'b'*64})
  self.assertEqual(self.ok('service','record_recording_media_verification',args),receipt)
  self.assertEqual(self.request('service','record_recording_media_verification',{**args,'p_sha256':'c'*64})[0],409)
  self.assertEqual(self.ok('service','recording_media_verification',reader)['measured_duration_ns'],'9007199254740993')
  self.assertIsNone(self.ok('service','recording_media_verification',{**reader,'p_revision':done['revision']-1}))
  self.assertEqual(self.ok('old','latest_recording_job',{'p_lecture':l}),done)
  self.assertEqual(self.ok('old','list_lecture_recordings',{'p_course':c})['recordings'],[])

 def test_output_observations_service_only_scoped_idempotent_and_not_ready(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  self.assertIsNone(self.ok('service','recording_output_snapshot',{'p_id':j['id']}))
  t=self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'});provider='EG_'+uuid.uuid4().hex
  done=self.ok('service','complete_recording_command',{'p_id':j['id'],'p_token':t['token'],'p_provider_id':provider,'p_provider_state':'complete'})
  s=self.ok('service','recording_output_snapshot',{'p_id':j['id']});self.assertEqual(s['provider_id'],provider)
  args={'p_id':j['id'],'p_revision':done['revision'],'p_provider_id':provider,'p_object_key':j['id']+'.mp4','p_bytes':'9007199254740993','p_duration_ns':'9223372036854775807','p_etag':'"v1"','p_prefix_sha256':'a'*64}
  reader={'p_id':j['id'],'p_revision':done['revision']}
  self.assertIsNone(self.ok('service','recording_output_evidence',reader))
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'recording_output_snapshot',{'p_id':j['id']})[0],(401,403))
   self.assertIn(self.request(who,'record_recording_output_observation',args)[0],(401,403))
   self.assertIn(self.request(who,'recording_output_evidence',reader)[0],(401,403))
  for change in [{'p_revision':done['revision']-1},{'p_provider_id':'EG_foreign'},{'p_object_key':str(uuid.uuid4())+'.mp4'}]:
   self.assertEqual(self.request('service','record_recording_output_observation',{**args,**change})[0],409)
  receipt=self.ok('service','record_recording_output_observation',args);self.assertEqual(receipt,{'id':j['id'],'revision':done['revision'],'observed':True})
  self.assertEqual(self.ok('service','record_recording_output_observation',args),receipt)
  self.assertEqual(self.ok('service','recording_output_evidence',reader),{'job_id':j['id'],'revision':done['revision'],'provider_id':provider,'object_key':j['id']+'.mp4','bytes':args['p_bytes'],'duration_ns':args['p_duration_ns'],'etag':'"v1"','prefix_sha256':'a'*64})
  self.assertIsNone(self.ok('service','recording_output_evidence',{**reader,'p_revision':done['revision']-1}))
  self.assertEqual(self.request('service','record_recording_output_observation',{**args,'p_etag':'"v2"'})[0],409)
  self.assertEqual(self.ok('old','latest_recording_job',{'p_lecture':l}),done)
  self.assertEqual(self.ok('old','list_lecture_recordings',{'p_course':c})['recordings'],[])

 @classmethod
 def setUpClass(cls):
  # Reuse the isolated stack/account fixture, not the other class's test methods.
  fixtures.LectureAuthorityHTTP.setUpClass.__func__(cls)
 def fixture(self):return fixtures.LectureAuthorityHTTP.fixture(self)
 def request(self,who,rpc,data):
  token=self.service if who=='service' else self.users[who][1] if who else None
  return self.stack.request('rest','/rpc/'+rpc,data,token)
 def ok(self,who,rpc,data):
  status,result=self.request(who,rpc,data);self.assertLess(status,300,f'{status}: {result}');return result
 def recording(self):
  c,l=self.fixture();r=str(uuid.uuid4());end=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=90)).isoformat()
  self.ok('service','register_lecture_recording',{'p_id':r,'p_lecture':l,'p_semester_end':end})
  self.ok('service','finish_lecture_recording',{'p_id':r,'p_state':'ready','p_revision':0});return c,l,r
 def allowed(self,r,who,download=False):return self.ok('service','lecture_recording_allowed',{'p_recording':r,'p_user':self.users[who][0],'p_download':download})
 def test_view_download_and_withdrawal_use_current_membership(self):
  c,l,r=self.recording();self.assertFalse(self.allowed(r,'student'));self.assertFalse(self.allowed(r,'old',True))
  self.assertEqual(self.ok('student','list_lecture_recordings',{'p_course':c})['recordings'],[])
  self.ok('old','set_lecture_recording_policy',{'p_id':r,'p_view':True,'p_download':False,'p_revision':1})
  self.assertTrue(self.allowed(r,'student'));self.assertFalse(self.allowed(r,'student',True))
  rows=self.ok('student','list_lecture_recordings',{'p_course':c})['recordings'];self.assertEqual(len(rows),1);self.assertNotIn('url',rows[0]);self.assertNotIn('object_key',rows[0])
  self.stack.sql(f"UPDATE public.course_enrollments SET status='dropped' WHERE course_id='{c}' AND student_id='{self.users['student'][0]}'")
  self.assertFalse(self.allowed(r,'student'));self.assertEqual(self.request('student','list_lecture_recordings',{'p_course':c})[0],403)
 def test_reassignment_transfers_policy_to_current_instructor_and_conflicts_are_409(self):
  c,l,r=self.recording();self.stack.sql(f"UPDATE public.courses SET instructor_id='{self.users['new'][0]}' WHERE id='{c}'")
  params={'p_id':r,'p_view':True,'p_download':False,'p_revision':1}
  self.assertEqual(self.request('old','set_lecture_recording_policy',params)[0],403)
  self.assertTrue(self.ok('new','list_lecture_recordings',{'p_course':c})['can_manage'])
  self.ok('new','set_lecture_recording_policy',params);self.assertEqual(self.request('new','set_lecture_recording_policy',params)[0],409)
  self.assertFalse(self.allowed(r,'old'));self.assertTrue(self.allowed(r,'new'))
 def test_browser_cannot_forge_ingestion_state_or_delivery_user(self):
  c,l,r=self.recording()
  for who in [None,*self.users]:
   for rpc,params in [('register_lecture_recording',{'p_id':str(uuid.uuid4()),'p_lecture':l,'p_semester_end':'2027-04-01T00:00:00Z'}),('finish_lecture_recording',{'p_id':r,'p_state':'ready','p_revision':1}),('lecture_recording_allowed',{'p_recording':r,'p_user':self.users['owner'][0],'p_download':False})]:
    self.assertIn(self.request(who,rpc,params)[0],(401,403))
 def test_expiry_is_server_enforced_for_every_role(self):
  c,l,r=self.recording();self.ok('old','set_lecture_recording_policy',{'p_id':r,'p_view':True,'p_download':True,'p_revision':1})
  self.stack.sql(f"UPDATE yhub_live_private.recordings SET semester_ends_at=clock_timestamp()-interval '31 days',expires_at=clock_timestamp() WHERE id='{r}'")
  for who in self.users:self.assertFalse(self.allowed(r,who));self.assertFalse(self.allowed(r,who,True))
  self.assertTrue(self.ok('old','list_lecture_recordings',{'p_course':c})['recordings'][0]['expired'])
 def test_trash_revokes_access_and_restore_uses_current_assignment(self):
  c,l,r=self.recording();self.ok('old','set_lecture_recording_policy',{'p_id':r,'p_view':True,'p_download':True,'p_revision':1})
  params={'p_id':r,'p_deleted':True,'p_revision':2}
  for who in [None,'student','new','service']:self.assertIn(self.request(who,'set_lecture_recording_trash',params)[0],(401,403))
  self.ok('old','set_lecture_recording_trash',params)
  for who in self.users:self.assertFalse(self.allowed(r,who));self.assertFalse(self.allowed(r,who,True))
  self.assertEqual(self.ok('student','list_lecture_recordings',{'p_course':c})['recordings'],[])
  self.assertEqual(self.request('old','set_lecture_recording_trash',params)[0],409)
  self.stack.sql(f"UPDATE public.courses SET instructor_id='{self.users['new'][0]}' WHERE id='{c}'")
  params={'p_id':r,'p_deleted':False,'p_revision':3}
  self.assertEqual(self.request('old','set_lecture_recording_trash',params)[0],403)
  self.ok('new','set_lecture_recording_trash',params);self.assertTrue(self.allowed(r,'new'));self.assertFalse(self.allowed(r,'student'));self.assertFalse(self.allowed(r,'new',True))
 def test_trash_deadline_is_enforced_even_for_owner(self):
  c,l,r=self.recording();self.ok('old','set_lecture_recording_trash',{'p_id':r,'p_deleted':True,'p_revision':1})
  self.stack.sql(f"UPDATE yhub_live_private.recordings SET deleted_at=clock_timestamp()-interval '7 days' WHERE id='{r}'")
  self.assertFalse(self.ok('owner','list_lecture_recordings',{'p_course':c})['recordings'][0]['can_restore'])
  self.assertEqual(self.request('owner','set_lecture_recording_trash',{'p_id':r,'p_deleted':False,'p_revision':2})[0],409)
 def test_retry_claims_are_service_only_and_receipts_cannot_be_replayed(self):
  c,l=self.fixture();r=str(uuid.uuid4());end=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=90)).isoformat()
  self.ok('service','register_lecture_recording',{'p_id':r,'p_lecture':l,'p_semester_end':end});self.ok('service','finish_lecture_recording',{'p_id':r,'p_state':'failed','p_revision':0})
  for who in [None,*self.users]:
   for rpc,args in [('verify_recording_retry',{'p_id':r,'p_revision':1,'p_recoverable':True}),('claim_recording_retries',{'p_limit':1}),('complete_recording_retry',{'p_id':r,'p_token':r,'p_revision':1,'p_ready':True,'p_recoverable':True})]:
    self.assertIn(self.request(who,rpc,args)[0],(401,403))
  self.ok('service','verify_recording_retry',{'p_id':r,'p_revision':1,'p_recoverable':True});self.stack.sql(f"UPDATE yhub_live_private.recordings SET retry_after=clock_timestamp()-interval '1 second' WHERE id='{r}'")
  t=next(x for x in self.ok('service','claim_recording_retries',{'p_limit':20}) if x['id']==r)
  params={'p_id':r,'p_token':t['token'],'p_revision':t['revision'],'p_ready':True,'p_recoverable':True}
  self.ok('service','complete_recording_retry',params);self.assertEqual(self.request('service','complete_recording_retry',params)[0],409)
  self.assertTrue(self.allowed(r,'old'));self.assertFalse(self.allowed(r,'student'));self.assertFalse(self.allowed(r,'old',True))
  row=self.ok('old','list_lecture_recordings',{'p_course':c})['recordings'][0];self.assertEqual(row['retry_attempts'],1);self.assertNotIn('retry_token',row)

 def test_recording_command_http_authority_idempotency_and_uncertain_fence(self):
  c,l=self.fixture();args={'p_lecture':l,'p_request':str(uuid.uuid4())}
  self.assertEqual(self.request('student','request_recording_start',args)[0],403)
  j=self.ok('old','request_recording_start',args);self.assertEqual(self.ok('old','request_recording_start',args),j);self.assertNotIn('dispatch_token',j)
  self.assertEqual(self.request('old','claim_recording_command',{'p_id':j['id'],'p_action':'start'})[0],403)
  t=self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'});self.assertIsNone(self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'}))
  receipt={'p_id':j['id'],'p_token':t['token'],'p_provider_id':None,'p_provider_state':'unknown'}
  self.assertEqual(self.ok('service','complete_recording_command',receipt)['state'],'uncertain')
  self.assertEqual(self.request('service','complete_recording_command',receipt)[0],409)
  self.assertEqual(self.request('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})[0],409)
 def test_recording_command_dispatch_rechecks_assignment_after_reservation(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  self.stack.sql(f"UPDATE public.courses SET instructor_id='{self.users['new'][0]}' WHERE id='{c}'")
  self.assertIsNone(self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'}))
  self.assertEqual(self.request('old','latest_recording_job',{'p_lecture':l})[0],403)
  self.assertEqual(self.ok('new','latest_recording_job',{'p_lecture':l})['state'],'cancelled')
  j=self.ok('new','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  self.assertEqual(self.ok('new','request_recording_stop',{'p_id':j['id'],'p_revision':j['revision']})['state'],'cancelled')

 def test_reconciliation_is_service_only_and_fences_old_receipts(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  t=self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'})
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'recording_reconciliation_snapshot',{'p_id':j['id']})[0],(401,403))
   self.assertIn(self.request(who,'reconcile_recording_job',{'p_id':j['id'],'p_revision':1,'p_provider_id':'EG_test','p_provider_state':'active'})[0],(401,403))
  s=self.ok('service','recording_reconciliation_snapshot',{'p_id':j['id']})
  params={'p_id':j['id'],'p_revision':s['revision'],'p_provider_id':'EG_'+uuid.uuid4().hex,'p_provider_state':'active'}
  recovered=self.ok('service','reconcile_recording_job',params);self.assertEqual(recovered['state'],'submitted');self.assertNotIn('provider_id',recovered)
  self.assertEqual(self.request('service','reconcile_recording_job',params)[0],409)
  self.assertEqual(self.request('service','complete_recording_command',{'p_id':j['id'],'p_token':t['token'],'p_provider_id':params['p_provider_id'],'p_provider_state':'complete'})[0],409)

 def test_reconciliation_candidate_scan_is_bounded_and_service_only(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'})
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'recording_reconciliation_candidates',{'p_after':None,'p_limit':5})[0],(401,403))
  cursor=None;found=[]
  for _ in range(100):
   rows=self.ok('service','recording_reconciliation_candidates',{'p_after':cursor,'p_limit':5});self.assertLessEqual(len(rows),5);found.extend(rows)
   if len(rows)<5:break
   cursor=rows[-1]
  else:self.fail('scan did not terminate')
  self.assertIn(j['id'],found);self.assertEqual(len(found),len(set(found)))
  self.assertEqual(self.request('service','recording_reconciliation_candidates',{'p_after':None,'p_limit':6})[0],400)

 def test_scheduler_lease_checkpoint_is_service_only_and_fenced(self):
  for who in [None,*self.users]:
   self.assertIn(self.request(who,'claim_recording_reconciliation_batch',{})[0],(401,403))
   self.assertIn(self.request(who,'finish_recording_reconciliation_batch',{'p_token':str(uuid.uuid4()),'p_failed':False})[0],(401,403))
  t=self.ok('service','claim_recording_reconciliation_batch',{});self.assertIsNotNone(t)
  self.assertIsNone(self.ok('service','claim_recording_reconciliation_batch',{}))
  args={'p_token':t['token'],'p_failed':False};self.assertTrue(self.ok('service','finish_recording_reconciliation_batch',args))
  self.assertEqual(self.request('service','finish_recording_reconciliation_batch',args)[0],409)
  self.assertIsNone(self.ok('service','claim_recording_reconciliation_batch',{}))

 def test_closed_recording_stop_is_service_only_and_single_use(self):
  c,l=self.fixture();j=self.ok('old','request_recording_start',{'p_lecture':l,'p_request':str(uuid.uuid4())})
  t=self.ok('service','claim_recording_command',{'p_id':j['id'],'p_action':'start'});provider='EG_'+uuid.uuid4().hex
  active=self.ok('service','complete_recording_command',{'p_id':j['id'],'p_token':t['token'],'p_provider_id':provider,'p_provider_state':'active'})
  args={'p_id':j['id'],'p_revision':active['revision']}
  self.assertIsNone(self.ok('service','claim_closed_recording_stop',args))
  for who in [None,*self.users]:self.assertIn(self.request(who,'claim_closed_recording_stop',args)[0],(401,403))
  self.ok('old','end_online_lecture',{'p_lecture':l});ticket=self.ok('service','claim_closed_recording_stop',args);self.assertEqual(ticket['provider_id'],provider)
  self.assertEqual(self.request('service','claim_closed_recording_stop',args)[0],409)
  done=self.ok('service','complete_recording_command',{'p_id':j['id'],'p_token':ticket['token'],'p_provider_id':provider,'p_provider_state':'complete'});self.assertEqual(done['state'],'finished')
