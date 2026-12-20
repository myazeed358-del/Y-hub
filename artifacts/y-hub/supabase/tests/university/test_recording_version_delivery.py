import unittest
from support import run,value,I,A,S,O
from test_recording_catalog import service,term_end,policy,recording
from test_lectures import setup_session
import test_recording_version_bindings as binding

def prepared():
 c,l,u,j=binding.prepared();service(binding.expression(j))
 service(f"public.register_lecture_recording('{j['id']}','{l}','{term_end()}')")
 service(f"public.finish_lecture_recording('{j['id']}','ready',0)")
 return c,l,u,j
def resolve(r,u=I,download=False):
 mode='NULL' if download is None else str(download).lower()
 return service(f"coalesce(public.lecture_recording_delivery('{r}','{u}',{mode}),'null'::jsonb)")

class RecordingVersionDelivery(unittest.TestCase):
 def test_resolver_returns_current_binding_and_catalog_revision_without_mutation(self):
  c,l,u,j=prepared();before=value('SELECT count(*) FROM public.audit_events')
  self.assertEqual(resolve(j['id']),{**binding.read(j),'catalog_revision':1})
  self.assertEqual(resolve(j['id'])['bytes'],'9007199254740993')
  self.assertIsNone(resolve(j['id'],u));self.assertIsNone(resolve(j['id'],I,True))
  self.assertIsNone(resolve(j['id'],I,None));self.assertEqual(value('SELECT count(*) FROM public.audit_events'),before)
 def test_unbound_legacy_catalog_and_foreign_lecture_do_not_resolve(self):
  c,l,u,_=setup_session();r=recording(l);self.assertIsNone(resolve(r))
  c,l,u,j=prepared();_,other,_,_=setup_session()
  run(f"UPDATE yhub_live_private.recordings SET lecture_id='{other}' WHERE id='{j['id']}'")
  self.assertIsNone(resolve(j['id']))
 def test_current_policy_enrollment_and_assignment_gate_delivery(self):
  c,l,u,j=prepared();r=j['id'];policy(r)
  self.assertEqual(resolve(r,u)['catalog_revision'],2);self.assertIsNone(resolve(r,u,True))
  policy(r,download=True,revision=2);self.assertEqual(resolve(r,u,True)['catalog_revision'],3)
  run(f"UPDATE public.course_enrollments SET status='dropped' WHERE course_id='{c}' AND student_id='{u}'")
  self.assertIsNone(resolve(r,u));self.assertIsNone(resolve(r,u,True))
  run(f"UPDATE public.courses SET instructor_id='{A}' WHERE id='{c}'")
  self.assertIsNone(resolve(r,I));self.assertIsNotNone(resolve(r,A))
 def test_processing_failed_expired_and_trashed_catalog_cannot_resolve(self):
  for change in ["state='processing'","state='failed'","expires_at=clock_timestamp()-interval '1 day',semester_ends_at=clock_timestamp()-interval '31 days'","deleted_at=clock_timestamp()"]:
   c,l,u,j=prepared();run(f"UPDATE yhub_live_private.recordings SET {change} WHERE id='{j['id']}'")
   with self.subTest(change=change):
    for who in [I,A,O]:self.assertIsNone(resolve(j['id'],who))
 def test_stale_job_source_and_verification_hide_delivery_target(self):
  for table,key,change in [('recording_jobs','id','revision=revision+1'),('recording_output_observations','job_id',"etag='\"other\"'"),('recording_media_verifications','job_id',"sha256='"+'c'*64+"'")]:
   c,l,u,j=prepared();run(f"UPDATE yhub_live_private.{table} SET {change} WHERE {key}='{j['id']}'")
   self.assertIsNone(resolve(j['id']))
 def test_all_browser_roles_are_denied_even_for_their_own_recordings(self):
  c,l,u,j=prepared();sql=f"SELECT public.lecture_recording_delivery('{j['id']}','{I}',false)"
  for who in [u,I,A,S,O]:self.assertNotEqual(run(sql,who,False).returncode,0)
  self.assertNotEqual(run('SET LOCAL ROLE anon;'+sql,check=False).returncode,0)
