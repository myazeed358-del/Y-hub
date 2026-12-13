import unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_lectures import setup_session
from test_recording_commands import reserve,claim,ack,latest
from test_recording_catalog import service

def completed():
 c,l,u,_=setup_session();j=ack(claim(reserve(l)),'complete');return c,l,u,j
def snapshot(j):return service(f"coalesce(public.recording_output_snapshot('{j['id']}'),'null'::jsonb)")
def expression(j,**changes):
 args=dict(p_id=j['id'],p_revision=j['revision'],p_provider_id='EG_'+j['id'].replace('-',''),p_object_key=j['id']+'.mp4',p_bytes='9007199254740993',p_duration_ns='9223372036854775807',p_etag='"v1"',p_prefix_sha256='a'*64);args.update(changes)
 def literal(v):return 'NULL' if v is None else "'"+str(v).replace("'","''")+"'"
 return 'public.record_recording_output_observation('+','.join(k+'=>'+literal(v) for k,v in args.items())+')'
def count(j):return int(value(f"SELECT count(*) FROM yhub_live_private.recording_output_observations WHERE job_id='{j['id']}'"))
class RecordingOutputObservations(unittest.TestCase):
 def test_evidence_reader_preserves_scope_precision_and_does_not_mutate(self):
  c,l,u,j=completed();service(expression(j));before=latest(l)
  events=value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}'")
  result=service(f"public.recording_output_evidence('{j['id']}',{j['revision']})")
  self.assertEqual(result,dict(job_id=j['id'],revision=j['revision'],provider_id='EG_'+j['id'].replace('-',''),object_key=j['id']+'.mp4',bytes='9007199254740993',duration_ns='9223372036854775807',etag='"v1"',prefix_sha256='a'*64))
  self.assertEqual(latest(l),before);self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}'"),events)
 def test_evidence_reader_rejects_missing_stale_or_changed_job_identity(self):
  c,l,u,j=completed()
  query=f"coalesce(public.recording_output_evidence('{j['id']}',{j['revision']}),'null'::jsonb)"
  self.assertIsNone(service(query));service(expression(j))
  for revision in [str(j['revision']-1),'NULL']:
   self.assertIsNone(service(f"coalesce(public.recording_output_evidence('{j['id']}',{revision}),'null'::jsonb)"))
  self.assertIsNone(service(f"coalesce(public.recording_output_evidence('{uuid.uuid4()}',{j['revision']}),'null'::jsonb)"))
  for assignment in ["state='submitted'","provider_state='failed'","revision=revision+1",f"provider_id='EG_{uuid.uuid4().hex}'"]:
   run(f"UPDATE yhub_live_private.recording_jobs SET {assignment} WHERE id='{j['id']}'")
   self.assertIsNone(service(query))
   run(f"UPDATE yhub_live_private.recording_jobs SET state='finished',provider_state='complete',revision={j['revision']},provider_id='EG_{j['id'].replace('-','')}' WHERE id='{j['id']}'")
 def test_evidence_reader_is_service_only_for_all_browser_roles(self):
  c,l,u,j=completed();service(expression(j));sql=f"SELECT public.recording_output_evidence('{j['id']}',{j['revision']})"
  for actor in [u,I,A,S,O]:self.assertNotEqual(run(sql,actor,False).returncode,0)
  self.assertNotEqual(run('SET LOCAL ROLE anon;'+sql,check=False).returncode,0)
 def test_persists_exact_values_once_without_mutating_job_or_catalog(self):
  c,l,u,j=completed();before=latest(l);s=snapshot(j);self.assertEqual(s['provider_id'],'EG_'+j['id'].replace('-',''))
  receipt=service(expression(j));self.assertEqual(receipt,dict(id=j['id'],revision=j['revision'],observed=True));self.assertEqual(service(expression(j)),receipt)
  self.assertEqual(latest(l),before);self.assertEqual(count(j),1)
  self.assertEqual(value(f"SELECT bytes::text||':'||duration_ns::text FROM yhub_live_private.recording_output_observations WHERE job_id='{j['id']}'"),'9007199254740993:9223372036854775807')
  self.assertEqual(value(f"SELECT count(*) FROM yhub_live_private.recordings WHERE lecture_id='{l}'"),'0')
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions @> ARRAY['recording_output_observed']"),'1')
 def test_only_finished_complete_jobs_have_snapshot_or_accept_evidence(self):
  for state in ['active','failed','aborted','limit_reached','unknown']:
   c,l,u,_=setup_session();j=ack(claim(reserve(l)),state);self.assertIsNone(snapshot(j))
   self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j),check=False).returncode,0);self.assertEqual(count(j),0)
  c,l,u,_=setup_session();j=reserve(l);self.assertIsNone(snapshot(j));self.assertIsNone(snapshot({'id':str(uuid.uuid4())}))
 def test_scope_stale_and_invalid_metadata_rejected(self):
  c,l,u,j=completed()
  for change in [dict(p_revision=j['revision']-1),dict(p_revision=None),dict(p_provider_id='EG_foreign'),dict(p_provider_id=None),dict(p_object_key=str(uuid.uuid4())+'.mp4'),dict(p_object_key=None),dict(p_bytes='23'),dict(p_bytes='024'),dict(p_bytes='9223372036854775808'),dict(p_bytes=None),dict(p_duration_ns='0'),dict(p_duration_ns='1.1'),dict(p_duration_ns=None),dict(p_etag='W/"weak"'),dict(p_etag=None),dict(p_prefix_sha256='A'*64),dict(p_prefix_sha256=None)]:
   with self.subTest(change=change):self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False).returncode,0)
  self.assertEqual(count(j),0)
 def test_conflicting_evidence_never_overwrites_first_observation(self):
  c,l,u,j=completed();service(expression(j));before=value(f"SELECT row_to_json(o) FROM yhub_live_private.recording_output_observations o WHERE job_id='{j['id']}'")
  for change in [dict(p_bytes='9007199254740994'),dict(p_duration_ns='1'),dict(p_etag='"v2"'),dict(p_prefix_sha256='b'*64)]:
   result=run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False);self.assertNotEqual(result.returncode,0);self.assertIn('observation conflict',result.stderr)
  self.assertEqual(value(f"SELECT row_to_json(o) FROM yhub_live_private.recording_output_observations o WHERE job_id='{j['id']}'"),before)
 def test_browser_roles_and_direct_service_table_access_denied(self):
  c,l,u,j=completed()
  for actor in [u,I,A,S,O]:
   for sql in [f"SELECT public.recording_output_snapshot('{j['id']}')",'SELECT '+expression(j),'SELECT * FROM yhub_live_private.recording_output_observations']:
    self.assertNotEqual(run(sql,actor,False).returncode,0)
  for role in ['anon','service_role']:
   self.assertNotEqual(run('SET LOCAL ROLE '+role+';SELECT * FROM yhub_live_private.recording_output_observations',check=False).returncode,0)
  for sql in [f"SELECT public.recording_output_snapshot('{j['id']}')",'SELECT '+expression(j)]:self.assertNotEqual(run('SET LOCAL ROLE anon;'+sql,check=False).returncode,0)
 def test_audit_failure_rolls_back_observation(self):
  c,l,u,j=completed();result=run("CREATE FUNCTION pg_temp.fail_output_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic output audit failure'; END $$; CREATE TRIGGER fail_output_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_output_audit();SET LOCAL ROLE service_role;SELECT "+expression(j),check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic output audit failure',result.stderr);self.assertEqual(count(j),0)
 def test_concurrent_identical_observations_share_one_audit(self):
  c,l,u,j=completed()
  with ThreadPoolExecutor(max_workers=2) as pool:receipts=list(pool.map(lambda _:service(expression(j)),range(2)))
  self.assertEqual(receipts[0],receipts[1]);self.assertEqual(count(j),1)
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions @> ARRAY['recording_output_observed']"),'1')
