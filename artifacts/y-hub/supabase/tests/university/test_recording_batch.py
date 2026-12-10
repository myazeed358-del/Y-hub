import unittest,uuid
from support import run,I,A,S,O
from test_lectures import setup_session
from test_recording_commands import reserve,claim,ack,stop
from test_recording_catalog import service

def page(after=None,limit=5):return service(f"public.recording_reconciliation_candidates({'NULL' if after is None else chr(39)+after+chr(39)},{limit})")
class RecordingBatch(unittest.TestCase):
 def test_pagination_visits_eligible_jobs_once_and_excludes_queued_terminal(self):
  expected=[]
  for _ in range(7):
   c,l,u,_=setup_session();j=reserve(l);claim(j);expected.append(j['id'])
  c,l,u,_=setup_session();queued=reserve(l)
  c,l,u,_=setup_session();cancelled=reserve(l);stop(cancelled)
  found=[];cursor=None
  for _ in range(100):
   rows=page(cursor);self.assertLessEqual(len(rows),5);self.assertEqual(rows,sorted(rows));found.extend(rows)
   if len(rows)<5:break
   cursor=rows[-1]
  else:self.fail('scan did not finish')
  self.assertEqual(len(found),len(set(found)));self.assertTrue(set(expected).issubset(found));self.assertNotIn(queued['id'],found);self.assertNotIn(cancelled['id'],found)
 def test_browser_roles_and_unbounded_sizes_denied(self):
  for actor in [I,A,S,O]:self.assertNotEqual(run('SELECT public.recording_reconciliation_candidates()',actor,False).returncode,0)
  for limit in ['NULL','0','6','1000']:
   self.assertNotEqual(run(f'SET LOCAL ROLE service_role;SELECT public.recording_reconciliation_candidates(NULL,{limit})',check=False).returncode,0)
 def test_scan_does_not_claim_dispatch_or_change_revision(self):
  c,l,u,_=setup_session();j=reserve(l);ticket=claim(j)
  page();active=ack(ticket);self.assertEqual(active['revision'],2)
