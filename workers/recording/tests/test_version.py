"""Version-pinned TLS readback and binding transport; database semantics tested separately."""
from dataclasses import asdict, replace
import json
import time
import unittest
from urllib.parse import urlsplit, parse_qs

from recording import version
import test_receipt as receipts
import test_source as transport
import test_stored as candidates
import test_verify as media

V1='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
V2='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
OID='cccccccc-cccc-cccc-cccc-cccccccccccc'
INFO='/storage/v1/object/info/lecture-recordings/verified/'


class Handler(candidates.Handler):
    def respond(self):
        if self.path != transport.BUCKET and self.path != version.WRITER and not self.path.startswith((INFO,candidates.PREFIX)):
            return super().respond()
        s, mode=self.server,self.server.mode
        raw=self.rfile.read(int(self.headers.get('Content-Length',0)))
        s.calls.append((self.command,self.path,dict(self.headers),raw))
        count=sum(m==self.command and p==self.path for m,p,_,_ in s.calls)
        status,headers=200,{'Content-Type':'application/json'}
        split=urlsplit(self.path);query=parse_qs(split.query);vid=query.get('versionId',[s.current_version])[0]
        if self.path==transport.BUCKET:
            result={'id':'lecture-recordings','public':False,'versioning_status':'ENABLED'}
            if mode=='disabled' or (mode=='suspended_after' and count==2):result['versioning_status']='SUSPENDED'
            if mode=='public_after' and count==2:result['public']=True
            data=json.dumps(result).encode()
        elif self.path==version.WRITER:
            p=json.loads(raw)
            result=dict(id=p['p_id'],revision=p['p_revision'],bucket='lecture-recordings',
                object_key='verified/'+p['p_id']+'/'+p['p_verification']['sha256']+'.mp4',
                bytes=p['p_verification']['bytes'],sha256=p['p_verification']['sha256'],
                object_id=p['p_object_id'],version_id=p['p_version_id'],etag=p['p_etag'])
            if mode=='stale_write' or p['p_evidence']!=s.evidence or (s.binding and s.binding!=result):status=409
            else:s.binding=result
            if mode=='drop_ack':self.close_connection=True;self.connection.close();return
            if mode=='wrong_ack':result={**result,'version_id':V2}
            data=json.dumps(result).encode()
        elif vid not in s.versions or mode=='deleted':
            status,data=404,b'{}'
        elif self.path.startswith(INFO):
            key=split.path.removeprefix('/storage/v1/object/info/lecture-recordings/')
            result={'id':OID,'version':vid,'name':key,'bucket_id':'lecture-recordings',
                    'is_versioned':True,'is_delete_marker':False,'size':len(s.versions[vid]),'content_type':'video/mp4'}
            changes={'legacy':{'is_versioned':False},'marker':{'is_delete_marker':True},
                     'foreign_bucket':{'bucket_id':'other'},'foreign_key':{'name':'other.mp4'},
                     'invalid_version':{'version':'../v'},'numeric_id':{'id':1},'wrong_size':{'size':True},
                     'wrong_type':{'content_type':'application/json'}}
            result.update(changes.get(mode,{}))
            if mode=='ignored_version' and query:result['version']=V2
            if mode=='changed_identity' and query and count==2:result['id']=V2
            if mode=='rotate_current' and not query:s.current_version=V2
            data=json.dumps(result).encode()
        else:
            data=s.versions[vid];headers={'Content-Type':'video/mp4','ETag':'"pinned-v1"'}
            if self.command=='GET':
                if mode=='wrong_digest':data=data[:-1]+bytes([data[-1]^1])
                if mode=='compressed':headers['Content-Encoding']='gzip'
                if mode=='precondition':status=412
                if mode=='redirect':status=302;headers['Location']='https://untrusted.invalid'
                if mode=='changed_source':s.evidence={**s.evidence,'etag':'"changed"'}
            if mode=='changed_head' and self.command=='HEAD' and count==2:headers['ETag']='"pinned-v2"'
        headers['Content-Length']=str(len(data))
        self.send_response(status)
        for k,v in headers.items():self.send_header(k,v)
        self.send_header('Connection','close');self.end_headers();self.close_connection=True
        if self.command!='HEAD':
            if mode=='stall' and self.command=='GET' and self.path.startswith(candidates.PREFIX):time.sleep(1.5)
            if mode=='truncated' and self.command=='GET' and self.path.startswith(candidates.PREFIX):data=data[:-10]
            try:self.wfile.write(data)
            except OSError:pass


class VersionBindings(unittest.TestCase):
    handler=Handler
    setUpClass=classmethod(transport.RecordingSource.setUpClass.__func__)
    stop_server=classmethod(transport.RecordingSource.stop_server.__func__)
    connection=transport.RecordingSource.connection
    download=transport.RecordingSource.download
    verified=receipts.MediaReceipt.verified
    persist=receipts.MediaReceipt.persist

    def setUp(self):
        transport.RecordingSource.setUp(self)
        self.server.versions={V1:self.server.media,V2:b'X'*len(self.server.media)}
        self.server.current_version=V1;self.server.binding=None

    def bind(self,r,**kwargs):
        return version.bind_recording_version(r,self.config,media.LIMITS,enabled=True,
                                              connection_factory=self.connection,**kwargs)

    def writes(self):return [json.loads(b) for m,p,h,b in self.server.calls if p==version.WRITER]

    def test_fixed_version_reads_and_full_digest_precede_binding(self):
        with self.verified() as r:
            self.persist(r);self.server.calls=[];b=self.bind(r)
            self.assertEqual(b.version_id,V1);self.assertEqual(b.object_id,OID);self.assertEqual(b.sha256,r.sha256)
            self.assertEqual(self.server.binding,asdict(b))
            self.assertEqual(self.writes()[0]['p_evidence'],asdict(r.evidence))
            self.assertEqual(self.writes()[0]['p_verification']['sha256'],r.sha256)
            reads=[(m,p,h) for m,p,h,_ in self.server.calls if p.startswith(candidates.PREFIX)]
            self.assertEqual([m for m,_,_ in reads],['HEAD','GET','HEAD'])
            self.assertTrue(all(p.endswith('?versionId='+V1) for _,p,_ in reads))
            self.assertEqual(reads[1][2]['If-Match'],'"pinned-v1"')
            self.assertFalse(any(m in ('DELETE','PUT','PATCH') for m,_,_,_ in self.server.calls))
            self.assertEqual(self.bind(r,version_id=V1),b)

    def test_current_overwrite_does_not_change_pinned_read(self):
        with self.verified() as r:
            self.persist(r);self.server.mode='rotate_current';self.server.calls=[]
            self.assertEqual(self.bind(r).version_id,V1);self.assertEqual(self.server.current_version,V2)
            self.server.mode='ok';self.server.calls=[]
            self.assertEqual(self.bind(r,version_id=V1).version_id,V1)
            self.assertTrue(all('?versionId='+V1 in p for _,p,_,_ in self.server.calls if p.startswith(INFO)))

    def test_expired_local_snapshot_does_not_prevent_pinned_readback(self):
        with self.verified() as r:self.persist(r)
        self.assertEqual(self.bind(r,version_id=V1).version_id,V1)

    def test_unsupported_versioning_and_invalid_info_never_write(self):
        with self.verified() as r:
            self.persist(r)
            for mode in ['disabled','legacy','marker','foreign_bucket','foreign_key','invalid_version',
                         'numeric_id','wrong_size','wrong_type','ignored_version','changed_identity','deleted']:
                self.server.mode=mode;self.server.calls=[]
                with self.subTest(mode=mode),self.assertRaises(version.VersionError):self.bind(r)
                self.assertEqual(self.writes(),[])

    def test_failed_full_readback_and_late_scope_changes_never_write(self):
        with self.verified() as r:
            self.persist(r)
            for mode in ['wrong_digest','compressed','precondition','redirect','truncated','changed_head',
                         'suspended_after','public_after','changed_source']:
                self.server.mode=mode;self.server.calls=[]
                with self.subTest(mode=mode),self.assertRaises(version.VersionError):self.bind(r)
                self.assertEqual(self.writes(),[])

    def test_missing_persisted_verification_prevents_storage_read(self):
        with self.verified() as r:
            self.server.calls=[]
            with self.assertRaises(version.VersionError):self.bind(r)
            self.assertFalse(any('/storage/' in p for _,p,_,_ in self.server.calls))

    def test_deleted_explicit_version_never_falls_back_to_current(self):
        with self.verified() as r:
            self.persist(r);self.server.current_version=V2;del self.server.versions[V1];self.server.calls=[]
            with self.assertRaises(version.VersionError):self.bind(r,version_id=V1)
            self.assertEqual(self.writes(),[])
            self.assertTrue(all(p.endswith('?versionId='+V1) for _,p,_,_ in self.server.calls if p.startswith(INFO)))

    def test_lost_or_invalid_ack_requires_explicit_retry(self):
        with self.verified() as r:
            self.persist(r)
            for mode in ['drop_ack','wrong_ack']:
                self.server.mode=mode;self.server.calls=[];self.server.binding=None
                with self.subTest(mode=mode),self.assertRaises(version.VersionError):self.bind(r)
                self.assertEqual(len(self.writes()),1);self.assertIsNotNone(self.server.binding)
                self.server.mode='ok';b=self.bind(r,version_id=V1)
                self.assertEqual(self.server.binding,asdict(b));self.assertEqual(len(self.writes()),2)

    def test_stale_writer_rejects_without_retry(self):
        with self.verified() as r:
            self.persist(r);self.server.mode='stale_write';self.server.calls=[]
            with self.assertRaises(version.VersionError):self.bind(r)
            self.assertEqual(len(self.writes()),1);self.assertIsNone(self.server.binding)

    def test_explicit_opt_in_and_safe_version_ids_required_before_network(self):
        with self.verified() as r:
            self.server.calls=[]
            for vid in ['',True,'../v',V1+'\n',V1+'?extra=1']:
                with self.assertRaises(version.VersionError):self.bind(r,version_id=vid)
            with self.assertRaises(version.VersionError):
                version.bind_recording_version(r,self.config,media.LIMITS,connection_factory=self.connection)
            self.assertEqual(self.server.calls,[])

    def test_cancellation_and_stall_are_bounded(self):
        with self.verified() as r:
            self.persist(r);self.server.calls=[]
            with self.assertRaises(version.VersionError):self.bind(r,cancelled=lambda:True)
            self.assertEqual(self.server.calls,[])
            self.server.mode='stall';start=time.monotonic()
            with self.assertRaisesRegex(version.VersionError,'^Recording version binding unavailable$'):self.bind(r)
            self.assertLess(time.monotonic()-start,3);self.assertEqual(self.writes(),[])
