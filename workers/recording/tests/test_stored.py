"""Local TLS candidate upload/readback with real decoding; no cloud object mutations."""
from dataclasses import replace
import hashlib
import json
import os
import threading
import time
import unittest

from recording import stored
import test_receipt as receipts
import test_source as transport
import test_verify as media

PREFIX = '/storage/v1/object/lecture-recordings/verified/'


class Handler(transport.Handler):
    def finish(self):
        try:
            super().finish()
        finally:
            if getattr(self, 'command', None) == 'POST' and getattr(self, 'path', '').startswith(PREFIX):
                self.server.upload_finished.set()

    def respond(self):
        if self.path != stored.READER and not self.path.startswith(PREFIX):
            return super().respond()
        s, mode = self.server, self.server.mode
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        s.calls.append((self.command, self.path, dict(self.headers), body))
        count = sum(m == self.command and p == self.path for m, p, _, _ in s.calls)
        status, headers = 200, {'Content-Type': 'application/json'}
        if self.path == stored.READER:
            p = s.receipts.get(media.JOB)
            result = None if p is None else dict(id=p['p_id'], revision=p['p_revision'],
                profile=p['p_profile'], sha256=p['p_sha256'], bytes=p['p_evidence']['bytes'],
                measured_duration_ns=p['p_duration_ns'], decoded_frames=p['p_frames'],
                width=p['p_width'], height=p['p_height'], audio_codec=p['p_audio_codec'])
            if mode == 'stale_receipt' and count >= 2:
                result = None
            if mode == 'changed_receipt' and result:
                result['sha256'] = 'a' * 64
            data = json.dumps(result).encode()
        elif self.command == 'POST':
            if self.path in s.objects:
                status = 400  # Supabase existing-object status; client must not overwrite/retry.
            elif mode == 'upload_denied':
                status = 403
            elif mode == 'upload_redirect':
                status = 307; headers['Location'] = 'https://elsewhere.invalid'
            else:
                s.objects[self.path] = body
            data = json.dumps({'Key': self.path.removeprefix('/storage/v1/object/'), 'Id': 'fixture-id'}).encode()
            if mode == 'wrong_ack':
                data = b'{"Key":"wrong/path"}'
            if mode == 'drop_ack':
                self.close_connection = True; self.connection.close(); return
        elif self.path not in s.objects:
            status, data = 404, b'{}'
        else:
            data = s.objects[self.path]
            headers = {'Content-Type': 'video/mp4', 'ETag': '"candidate-v1"'}
            if mode == 'weak_etag':
                headers['ETag'] = 'W/"candidate-v1"'
            if mode == 'changed_head' and self.command == 'HEAD' and count == 2:
                headers['ETag'] = '"candidate-v2"'
            if self.command == 'GET':
                if mode == 'wrong_digest':
                    data = data[:-1] + bytes([data[-1] ^ 1])
                if mode == 'changed_source':
                    s.evidence = {**s.evidence, 'etag': '"new-source"'}
                if mode == 'get_etag':
                    headers['ETag'] = '"candidate-v2"'
                if mode == 'get_denied':
                    status = 403
                if mode == 'get_precondition':
                    status = 412
                if mode == 'get_redirect':
                    status = 302; headers['Location'] = 'https://elsewhere.invalid'
                if mode == 'mime':
                    headers['Content-Type'] = 'text/plain'
                if mode == 'compressed':
                    headers['Content-Encoding'] = 'gzip'
                if mode == 'range':
                    headers['Content-Range'] = 'bytes 0-1/2'
        headers['Content-Length'] = str(len(data))
        if mode == 'wrong_length' and self.command == 'HEAD':
            headers['Content-Length'] = str(len(data) + 1)
        self.send_response(status)
        for k,v in headers.items(): self.send_header(k,v)
        if mode == 'duplicate_length' and self.command == 'GET':
            self.send_header('Content-Length', str(len(data)))
        self.send_header('Connection','close'); self.end_headers(); self.close_connection = True
        if self.command != 'HEAD':
            if mode == 'stall_readback' and self.command == 'GET': time.sleep(1.5)
            if mode == 'truncated' and self.command == 'GET': data = data[:-100]
            try: self.wfile.write(data)
            except OSError: pass


class StoredRecording(unittest.TestCase):
    handler = Handler
    setUpClass = classmethod(transport.RecordingSource.setUpClass.__func__)
    stop_server = classmethod(transport.RecordingSource.stop_server.__func__)
    connection = transport.RecordingSource.connection
    download = transport.RecordingSource.download
    verified = receipts.MediaReceipt.verified
    persist = receipts.MediaReceipt.persist

    def setUp(self):
        transport.RecordingSource.setUp(self)
        self.server.objects = {}
        self.server.upload_finished = threading.Event()

    def upload(self, result, **kwargs):
        return stored.upload_verified_recording(result, self.config, media.LIMITS, enabled=True,
                                                 connection_factory=self.connection, **kwargs)

    def inspect(self, result, **kwargs):
        return stored.inspect_stored_recording(result, self.config, media.LIMITS,
                                               connection_factory=self.connection, **kwargs)

    def uploads(self):
        return [(p,h,b) for m,p,h,b in self.server.calls if m == 'POST' and p.startswith(PREFIX)]

    def test_decode_receipt_upload_and_full_readback(self):
        with self.verified() as r:
            self.persist(r); self.server.calls = []
            result = self.upload(r)
            self.assertEqual(result, stored.StoredObservation(media.JOB,2,
                'verified/'+media.JOB+'/'+r.sha256+'.mp4',r.evidence.bytes,r.sha256,'"candidate-v1"'))
            path,headers,body = self.uploads()[0]
            self.assertEqual(body,r.path.read_bytes())
            self.assertEqual(hashlib.sha256(body).hexdigest(),result.sha256)
            self.assertEqual(headers['x-upsert'],'false')
            self.assertEqual(headers['Content-Length'],str(len(body)))
            self.assertNotIn('Transfer-Encoding',headers)
            self.assertEqual(headers['Content-Type'],'video/mp4')
            self.assertEqual([(m,p) for m,p,_,_ in self.server.calls if p.startswith(PREFIX)],
                             [('POST',path),('HEAD',path),('GET',path),('HEAD',path)])
            for m,p,h,_ in self.server.calls:
                if p.startswith(PREFIX) and m == 'GET': self.assertEqual(h['If-Match'],'"candidate-v1"')
            self.assertNotIn(str(r.path),repr(result)); self.assertNotIn(self.config.service_key,repr(result))
            self.assertFalse(any(p == transport.VERIFY_RPC for _,p,_,_ in self.server.calls))

    def test_large_valid_media_streams_multiple_chunks(self):
        self.server.media += (160008).to_bytes(4,'big') + b'free' + b'\0'*160000
        self.server.evidence['bytes'] = str(len(self.server.media))
        with self.verified() as r:
            self.persist(r); result = self.upload(r)
            self.assertEqual(result.sha256,hashlib.sha256(self.server.media).hexdigest())
            self.assertEqual(self.uploads()[0][2],self.server.media)

    def test_missing_or_changed_receipt_prevents_upload(self):
        with self.verified() as r:
            with self.assertRaises(stored.StoredError): self.upload(r)
            self.persist(r); self.server.mode = 'changed_receipt'
            with self.assertRaises(stored.StoredError): self.upload(r)
            self.assertEqual(self.uploads(),[])

    def test_explicit_upload_opt_in_is_required(self):
        with self.verified() as r:
            self.server.calls = []
            with self.assertRaises(stored.StoredError):
                stored.upload_verified_recording(r,self.config,media.LIMITS,connection_factory=self.connection)
            self.assertEqual(self.server.calls,[])

    def test_existing_object_never_overwritten_and_explicit_inspection_succeeds(self):
        with self.verified() as r:
            self.persist(r); first = self.upload(r); original = dict(self.server.objects)
            with self.assertRaises(stored.StoredError): self.upload(r)
            self.assertEqual(self.server.objects,original); self.assertEqual(len(self.uploads()),2)
            self.assertEqual(self.inspect(r),first); self.assertEqual(len(self.uploads()),2)

    def test_lost_or_wrong_ack_does_not_retry_or_cleanup_uploaded_candidate(self):
        with self.verified() as r:
            self.persist(r)
            for mode in ['drop_ack','wrong_ack']:
                self.server.mode=mode; self.server.calls=[]; self.server.objects={}
                with self.subTest(mode=mode), self.assertRaises(stored.StoredError): self.upload(r)
                self.assertEqual(len(self.uploads()),1); self.assertEqual(len(self.server.objects),1)
                self.server.mode='ok'; self.assertEqual(self.inspect(r).sha256,r.sha256)
                self.assertEqual(len(self.uploads()),1)

    def test_failed_readback_never_returns_binding_or_deletes_candidate(self):
        with self.verified() as r:
            self.persist(r)
            for mode in ['weak_etag','changed_head','wrong_digest','get_etag','get_denied',
                         'get_precondition','get_redirect','mime','compressed','range',
                         'wrong_length','duplicate_length','truncated','stale_receipt','changed_source']:
                self.server.mode=mode; self.server.calls=[]; self.server.objects={}
                with self.subTest(mode=mode), self.assertRaises(stored.StoredError): self.upload(r)
                self.assertEqual(len(self.uploads()),1); self.assertEqual(len(self.server.objects),1)
                self.assertTrue(all(m not in ('DELETE','PUT','PATCH') for m,_,_,_ in self.server.calls))

    def test_public_bucket_prevents_upload(self):
        with self.verified() as r:
            self.persist(r); self.server.mode='public'
            with self.assertRaises(stored.StoredError): self.upload(r)
            self.assertEqual(self.uploads(),[])

    def test_bucket_becoming_public_after_upload_blocks_success(self):
        with self.verified() as r:
            self.persist(r); self.server.calls=[]; self.server.mode='public_after'
            with self.assertRaises(stored.StoredError): self.upload(r)
            self.assertEqual(len(self.uploads()),1)

    def test_invalid_summary_or_disabled_transport_makes_no_requests(self):
        with self.verified() as r:
            self.server.calls=[]
            for change in [dict(sha256='../bad'),dict(width=True),dict(decoded_frames=0)]:
                with self.assertRaises(stored.StoredError): self.upload(replace(r,**change))
            with self.assertRaises(stored.StoredError):
                stored.upload_verified_recording(r,replace(self.config,enabled=False),media.LIMITS,
                    enabled=True,connection_factory=self.connection)
            self.assertEqual(self.server.calls,[])

    def test_snapshot_change_while_checking_current_receipt_prevents_upload(self):
        with self.verified() as r:
            self.persist(r); self.server.calls=[]; changed=False
            def connect(*args,**kwargs):
                nonlocal changed
                if not changed:
                    changed=True; r.path.chmod(0o600)
                    data=bytearray(r.path.read_bytes()); data[-1]^=1; r.path.write_bytes(data)
                return self.connection(*args,**kwargs)
            with self.assertRaises(stored.StoredError):
                stored.upload_verified_recording(r,self.config,media.LIMITS,enabled=True,connection_factory=connect)
            self.assertEqual(self.uploads(),[])

    def test_mutation_during_stream_does_not_return_success_or_attempt_readback(self):
        self.server.media += (160008).to_bytes(4,'big') + b'free' + b'\0'*160000
        self.server.evidence['bytes']=str(len(self.server.media))
        with self.verified() as r:
            self.persist(r); self.server.calls=[]; changed=False
            def connect(*args,**kwargs):
                conn=self.connection(*args,**kwargs); send=conn.send
                def checked(data):
                    nonlocal changed
                    send(data)
                    if not changed and isinstance(data,bytes) and len(data)==65536:
                        changed=True; r.path.chmod(0o600)
                        with r.path.open('r+b') as f: f.seek(-1,2); f.write(b'X')
                conn.send=checked
                return conn
            with self.assertRaises(stored.StoredError):
                stored.upload_verified_recording(r,self.config,media.LIMITS,enabled=True,connection_factory=connect)
            self.assertTrue(changed)
            # The remote handler may finish after the client rejects the stream.
            # Drain this request before the next test resets shared fixture state.
            self.assertTrue(self.server.upload_finished.wait(2))
            self.assertFalse(any(m in ('HEAD','GET') and p.startswith(PREFIX) for m,p,_,_ in self.server.calls))

    def test_total_deadline_covers_all_requests(self):
        with self.verified() as r:
            self.persist(r); self.server.calls=[]; self.server.mode='slow_all'
            with self.assertRaises(stored.StoredError):
                stored.upload_verified_recording(r,self.config,replace(media.LIMITS,timeout_seconds=1),
                    enabled=True,connection_factory=self.connection)
            self.assertEqual(self.uploads(),[])

    def test_upload_denial_and_redirect_do_not_retry(self):
        with self.verified() as r:
            self.persist(r)
            for mode in ['upload_denied','upload_redirect']:
                self.server.calls=[]; self.server.mode=mode
                with self.subTest(mode=mode), self.assertRaises(stored.StoredError): self.upload(r)
                self.assertEqual(len(self.uploads()),1); self.assertEqual(self.server.objects,{})

    def test_mutated_snapshot_and_nonregular_paths_do_not_upload(self):
        with self.verified() as r:
            self.persist(r)
            link=r.path.parent/'link'; link.symlink_to(r.path)
            fifo=r.path.parent/'fifo'; os.mkfifo(fifo)
            for path in [link,fifo,r.path.parent]:
                with self.assertRaises(stored.StoredError): self.upload(replace(r,path=path))
            data=bytearray(r.path.read_bytes()); data[-1]^=1; r.path.chmod(0o600); r.path.write_bytes(data)
            with self.assertRaises(stored.StoredError): self.upload(r)
            self.assertEqual(self.uploads(),[])

    def test_expired_snapshot_cannot_upload_but_read_only_reconciliation_works(self):
        with self.verified() as r:
            self.persist(r); first=self.upload(r)
        with self.assertRaises(stored.StoredError): self.upload(r)
        self.assertEqual(self.inspect(r),first); self.assertEqual(len(self.uploads()),1)

    def test_cancellation_stops_before_network_and_stalled_read_is_bounded(self):
        with self.verified() as r:
            self.persist(r); self.server.calls=[]
            with self.assertRaises(stored.StoredError): self.upload(r,cancelled=lambda:True)
            self.assertEqual(self.server.calls,[])
            self.server.mode='stall_readback'; start=time.monotonic()
            with self.assertRaisesRegex(stored.StoredError,'^Stored recording unavailable$'): self.upload(r)
            self.assertLess(time.monotonic()-start,3)
            self.assertEqual(len(self.uploads()),1)

    def test_read_only_inspection_never_creates_missing_object(self):
        with self.verified() as r:
            self.persist(r)
            with self.assertRaises(stored.StoredError): self.inspect(r)
            self.assertEqual(self.uploads(),[]); self.assertEqual(self.server.objects,{})
