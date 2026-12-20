import json,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from support import run,value,I,A,S,O
from test_recording_catalog import service
from test_recording_commands import latest
import test_recording_media_verifications as media

def prepared():
 c,l,u,j=media.prepared();service(media.expression(j));return c,l,u,j
def read(j):return service(f"coalesce(public.recording_version_binding('{j['id']}',{j['revision']}),'null'::jsonb)")
def expression(j,**changes):
 args=dict(p_id=j['id'],p_revision=j['revision'],p_evidence=media.evidence(j),p_verification=media.read(j),p_object_id=str(uuid.uuid5(uuid.NAMESPACE_URL,j['id'])),p_version_id=str(uuid.uuid5(uuid.NAMESPACE_DNS,j['id'])),p_etag='"stored-v1"');args.update(changes)
 def literal(v):
  if v is None:return 'NULL'
  if isinstance(v,dict):return "'"+json.dumps(v).replace("'","''")+"'::jsonb"
  return "'"+str(v).replace("'","''")+"'"
 return 'public.record_recording_version_binding('+','.join(k+'=>'+literal(v) for k,v in args.items())+')'
def count(j):return value(f"SELECT count(*) FROM yhub_live_private.recording_version_bindings WHERE job_id='{j['id']}'")

class RecordingVersionBindings(unittest.TestCase):
 def test_roundtrip_is_idempotent_audited_and_not_ready(self):
  c,l,u,j=prepared();before=latest(l);self.assertIsNone(read(j));r=service(expression(j))
  self.assertEqual(r,dict(id=j['id'],revision=j['revision'],bucket='lecture-recordings',object_key='verified/'+j['id']+'/'+'b'*64+'.mp4',bytes='9007199254740993',sha256='b'*64,object_id=str(uuid.uuid5(uuid.NAMESPACE_URL,j['id'])),version_id=str(uuid.uuid5(uuid.NAMESPACE_DNS,j['id'])),etag='"stored-v1"'))
  self.assertEqual(read(j),r);self.assertEqual(service(expression(j)),r);self.assertEqual(latest(l),before)
  self.assertEqual(value(f"SELECT count(*) FROM yhub_live_private.recordings WHERE lecture_id='{l}'"),'0')
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions @> ARRAY['recording_version_bound']"),'1')
 def test_missing_stale_or_forged_evidence_fails(self):
  c,l,u,j=media.prepared();self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j),check=False).returncode,0)
  service(media.expression(j));e=media.evidence(j);v=media.read(j)
  for change in [dict(p_revision=None),dict(p_revision=j['revision']-1),dict(p_evidence=None),dict(p_verification=None),dict(p_evidence={**e,'etag':'"changed"'}),dict(p_verification={**v,'sha256':'c'*64}),dict(p_verification={**v,'bytes':9007199254740993}),dict(p_verification={**v,'extra':True})]:
   with self.subTest(change=change):
    r=run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False);self.assertNotEqual(r.returncode,0);self.assertIn('version evidence',r.stderr)
  self.assertEqual(count(j),'0')
 def test_conflicting_version_object_and_etag_preserve_first(self):
  c,l,u,j=prepared();first=service(expression(j))
  for change in [dict(p_object_id=str(uuid.uuid4())),dict(p_version_id=str(uuid.uuid4())),dict(p_etag='"other"')]:
   r=run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False);self.assertNotEqual(r.returncode,0);self.assertIn('Version binding conflict',r.stderr)
  self.assertEqual(read(j),first)
 def test_invalid_identity_cannot_bind(self):
  c,l,u,j=prepared()
  for change in [dict(p_object_id=None),dict(p_version_id=None),dict(p_etag=None),dict(p_etag='W/"v1"'),dict(p_etag='""'),dict(p_etag='"line\nbreak"'),dict(p_etag='"'+'x'*513+'"')]:
   self.assertNotEqual(run('SET LOCAL ROLE service_role;SELECT '+expression(j,**change),check=False).returncode,0)
  self.assertEqual(count(j),'0')
 def test_reader_hides_stale_source_revision_and_verification(self):
  c,l,u,j=prepared();service(expression(j))
  for table,column,changed,original in [('recording_jobs','revision',str(j['revision']+1),str(j['revision'])),('recording_output_observations','etag',"'\"new\"'","'\"stable\"'"),('recording_media_verifications','sha256',"'"+'c'*64+"'","'"+'b'*64+"'")]:
   key='id' if table=='recording_jobs' else 'job_id'
   # Capture the exact old value; do not depend on another fixture's ETag.
   old=value(f"SELECT quote_literal({column}) FROM yhub_live_private.{table} WHERE {key}='{j['id']}'")
   run(f"UPDATE yhub_live_private.{table} SET {column}={changed} WHERE {key}='{j['id']}'")
   self.assertIsNone(read(j));self.assertEqual(count(j),'1')
   run(f"UPDATE yhub_live_private.{table} SET {column}={old} WHERE {key}='{j['id']}'")
  self.assertIsNotNone(read(j))
 def test_browser_roles_and_direct_service_table_access_denied(self):
  c,l,u,j=prepared();sql=expression(j)
  for actor in [u,I,A,S,O]:
   for q in ['SELECT '+sql,f"SELECT public.recording_version_binding('{j['id']}',{j['revision']})",'SELECT * FROM yhub_live_private.recording_version_bindings']:
    self.assertNotEqual(run(q,actor,False).returncode,0)
  for role in ['anon','service_role']:
   self.assertNotEqual(run('SET LOCAL ROLE '+role+';SELECT * FROM yhub_live_private.recording_version_bindings',check=False).returncode,0)
  for q in ['SELECT '+sql,f"SELECT public.recording_version_binding('{j['id']}',{j['revision']})"]:
   self.assertNotEqual(run('SET LOCAL ROLE anon;'+q,check=False).returncode,0)
 def test_audit_failure_rolls_back_binding(self):
  c,l,u,j=prepared();sql=expression(j)
  r=run("CREATE FUNCTION pg_temp.fail_binding_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic binding audit failure'; END $$;CREATE TRIGGER fail_binding_audit BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_binding_audit();SET LOCAL ROLE service_role;SELECT "+sql,check=False)
  self.assertNotEqual(r.returncode,0);self.assertIn('synthetic binding audit failure',r.stderr);self.assertEqual(count(j),'0')
 def test_concurrent_identical_and_conflicting_bindings(self):
  c,l,u,j=prepared();sql=expression(j)
  with ThreadPoolExecutor(max_workers=2) as pool:r=list(pool.map(lambda _:service(sql),range(2)))
  self.assertEqual(r[0],r[1]);self.assertEqual(count(j),'1')
  self.assertEqual(value(f"SELECT count(*) FROM public.audit_events WHERE entity_id='{j['id']}' AND actions @> ARRAY['recording_version_bound']"),'1')
  c,l,u,j=prepared();queries=[expression(j,p_version_id=str(uuid.uuid4())) for _ in range(2)]
  with ThreadPoolExecutor(max_workers=2) as pool:r=list(pool.map(lambda q:run('SET LOCAL ROLE service_role;SELECT '+q,check=False).returncode,queries))
  self.assertEqual(r.count(0),1);self.assertEqual(count(j),'1')
