import unittest,uuid
from support import run,value,I,A,S

# Temporarily grant broad access to prove the restrictive policy overrides it.
# Every call rolls back its own grants/policy/fixture objects.
def setup():
 return "GRANT ALL ON storage.objects TO anon,authenticated,service_role; CREATE POLICY synthetic_storage_all ON storage.objects FOR ALL TO anon,authenticated USING(true) WITH CHECK(true); INSERT INTO storage.objects(bucket_id,name) VALUES('lecture-recordings','synthetic.mp4'),('synthetic-other','other.txt');"
class RecordingStorage(unittest.TestCase):
 def test_private_bucket_exists(self):
  self.assertEqual(value("SELECT public FROM storage.buckets WHERE id='lecture-recordings'"),'f')
 def test_even_owner_admin_and_anon_cannot_read_objects_directly(self):
  for actor in [I,A,S,None]:
   role='authenticated' if actor else 'anon';identity=f"SET LOCAL request.jwt.claim.sub='{actor}';" if actor else ''
   out=value(setup()+f"SET LOCAL ROLE {role};{identity} SELECT count(*) FROM storage.objects WHERE bucket_id='lecture-recordings'; ROLLBACK")
   self.assertEqual(out,'0')
 def test_cannot_upload_or_move_into_gateway_bucket(self):
  for statement in ["INSERT INTO storage.objects(bucket_id,name) VALUES('lecture-recordings','forged.mp4')","UPDATE storage.objects SET bucket_id='lecture-recordings' WHERE bucket_id='synthetic-other'"]:
   result=run(setup()+f"SET LOCAL ROLE authenticated;{statement}",check=False)
   self.assertNotEqual(result.returncode,0);self.assertIn('row-level security',result.stderr)
 def test_cannot_update_or_delete_existing_recording_bytes(self):
  for statement in ["UPDATE storage.objects SET name='forged.mp4' WHERE bucket_id='lecture-recordings' RETURNING id","DELETE FROM storage.objects WHERE bucket_id='lecture-recordings' RETURNING id"]:
   self.assertEqual(value(setup()+f"SET LOCAL ROLE authenticated;{statement};ROLLBACK"),'')
 def test_unrelated_buckets_and_trusted_service_are_unchanged(self):
  self.assertEqual(value(setup()+"SET LOCAL ROLE authenticated;SELECT count(*) FROM storage.objects WHERE bucket_id='synthetic-other';ROLLBACK"),'1')
  self.assertEqual(value(setup()+"SET LOCAL ROLE service_role;SELECT count(*) FROM storage.objects WHERE bucket_id='lecture-recordings';ROLLBACK"),'1')
