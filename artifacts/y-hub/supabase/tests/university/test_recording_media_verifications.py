import json,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_recording_commands import latest
from test_recording_catalog import service
from test_recording_output_observations import completed,expression as observe


def prepared():
 c,l,u,j=completed();service(observe(j));return c,l,u,j

def evidence(j):return service(f"coalesce(public.recording_output_evidence('{j['id']}',{j['revision']}),'null'::jsonb)")
def read(j):return service(f"coalesce(public.recording_media_verification('{j['id']}',{j['revision']}),'null'::jsonb)")
def expression(j,**changes):
 args=dict(p_id=j['id'],p_revision=j['revision'],p_evidence=changes['p_evidence'] if 'p_evidence' in changes else evidence(j),p_profile='mp4-h264-aac-v1',p_sha256='b'*64,p_duration_ns='9007199254740993',p_frames='300',p_width=1280,p_height=720,p_audio_codec='aac');args.update(changes)
 def literal(v):
  if v is None:return 'NULL'
  if isinstance(v,dict):return "'"+json.dumps(v).replace("'","''")+"'::jsonb"
  return "'"+str(v).replace("'","''")+"'"
 return 'public.record_recording_media_verification('+','.join(k+'=>'+literal(v) for k,v in args.items())+')'
def count(j):return value(f"SELECT count(*) FROM yhub_live_private.recording_media_verifications WHERE job_id='{j['id']}'")

class RecordingMediaVerifications(unittest.TestCase):
 def test_roundtrip_idempotency_precision_and_no_readiness(self):
  c,l,u,j=prepared();self.assertIsNone(read(j));before=latest(l)
  expected=dict(id=j['id'],revision=j['revision'],profile='mp4-h264-aac-v1',sha256='b'*64)
  self.assertEqual(service(expression(j)),expected);self.assertEqual(service(expression(j)),expected)
  self.assertEqual(read(j),{**expected,'bytes':'9007199254740993','measured_duration_ns':'9007199254740993','decoded_frames':'300','width':1280,'height':720,'audio_codec':'aac'})
  self.assertEqual(latest(l),before);self.assertEqual(count(j),'1')
  self.assertEqual(value(f"SELECT count(*) FROM yhub_live_private.recordings WHERE lecture_id='{l}'"),'0')
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions @> ARRAY['recording_media_verified']"),'1')
 def test_missing_stale_and_altered_evidence_rejected(self):
  c,l,u,j=completed();self.assertIsNone(read(j));self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j),check=False).returncode,0)
  service(observe(j));e=evidence(j)
  changes=[dict(p_revision=j['revision']-1),dict(p_revision=None),dict(p_evidence=None)]
  changes += [dict(p_evidence={**e,key:val}) for key,val in [('job_id',str(uuid.uuid4())),('provider_id','EG_foreign'),('object_key','other.mp4'),('etag','"new"'),('prefix_sha256','c'*64),('bytes',9007199254740993),('extra','unexpected')]]
  for change in changes:
   with self.subTest(change=change):self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False).returncode,0)
  self.assertEqual(count(j),'0')
 def test_conflicting_digest_or_summary_preserves_first_result(self):
  c,l,u,j=prepared();service(expression(j));before=read(j)
  for change in [dict(p_sha256='c'*64),dict(p_duration_ns='1'),dict(p_frames='301'),dict(p_width=640),dict(p_height=480),dict(p_audio_codec=None)]:
   result=run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False);self.assertNotEqual(result.returncode,0);self.assertIn('verification conflict',result.stderr)
  self.assertEqual(read(j),before)
 def test_invalid_summary_and_unknown_profile_cannot_be_recorded(self):
  c,l,u,j=prepared()
  for change in [dict(p_profile='future'),dict(p_profile=None),dict(p_sha256=None),dict(p_sha256='G'*64),dict(p_duration_ns='0'),dict(p_duration_ns=None),dict(p_duration_ns='9223372036854775808'),dict(p_frames='01'),dict(p_frames=None),dict(p_width=0),dict(p_height=None),dict(p_audio_codec='opus')]:
   with self.subTest(change=change):self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False).returncode,0)
  self.assertEqual(count(j),'0');service(expression(j,p_audio_codec=None));self.assertIsNone(read(j)['audio_codec'])
 def test_reader_hides_receipt_when_job_or_source_is_no_longer_current(self):
  c,l,u,j=prepared();e=evidence(j);service(expression(j));run(f"UPDATE yhub_live_private.recording_jobs SET revision=revision+1 WHERE id='{j['id']}'")
  self.assertIsNone(read(j));self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j,p_evidence=e),check=False).returncode,0)
  run(f"UPDATE yhub_live_private.recording_jobs SET revision={j['revision']} WHERE id='{j['id']}'")
  run(f"UPDATE yhub_live_private.recording_output_observations SET etag='\"changed\"' WHERE job_id='{j['id']}'")
  self.assertIsNone(read(j));self.assertEqual(count(j),'1')
 def test_browser_roles_and_direct_table_access_are_denied(self):
  c,l,u,j=prepared();write=expression(j)
  for actor in [u,I,A,S,O]:
   for sql in ['SELECT '+write,f"SELECT public.recording_media_verification('{j['id']}',{j['revision']})",'SELECT * FROM yhub_live_private.recording_media_verifications']:
    self.assertNotEqual(run(sql,actor,False).returncode,0)
  for role in ['anon','service_role']:
   self.assertNotEqual(run('SET LOCAL ROLE '+role+';SELECT * FROM yhub_live_private.recording_media_verifications',check=False).returncode,0)
  for sql in ['SELECT '+write,f"SELECT public.recording_media_verification('{j['id']}',{j['revision']})"]:
   self.assertNotEqual(run('SET LOCAL ROLE anon;'+sql,check=False).returncode,0)
 def test_audit_failure_rolls_back_result(self):
  c,l,u,j=prepared();sql=expression(j)
  result=run("CREATE FUNCTION pg_temp.fail_media_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic media audit failure'; END $$; CREATE TRIGGER fail_media_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_media_audit();SET LOCAL ROLE service_role;SELECT "+sql,check=False)
  self.assertNotEqual(result.returncode,0);self.assertIn('synthetic media audit failure',result.stderr);self.assertEqual(count(j),'0')
 def test_concurrent_duplicate_and_conflicting_writers(self):
  c,l,u,j=prepared();sql=expression(j)
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:service(sql),range(2)))
  self.assertEqual(results[0],results[1]);self.assertEqual(count(j),'1')
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions @> ARRAY['recording_media_verified']"),'1')
  c,l,u,j=prepared();queries=[expression(j,p_sha256=x*64) for x in ['a','b']]
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda q:run('SET LOCAL ROLE service_role;SELECT '+q,check=False).returncode,queries))
  self.assertEqual(results.count(0),1);self.assertEqual(count(j),'1')
