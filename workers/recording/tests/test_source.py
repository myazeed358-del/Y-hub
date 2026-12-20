"""Loopback HTTPS source fixtures plus actual local media decoding; no cloud access."""
from dataclasses import asdict, replace
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import ssl
import subprocess
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from recording import source
from recording.verify import verify_recording
import test_verify as fixtures

RPC = '/rest/v1/rpc/recording_output_evidence'
BUCKET = '/storage/v1/bucket/lecture-recordings'
OBJECT = '/storage/v1/object/lecture-recordings/' + fixtures.JOB + '.mp4'
VERIFY_RPC = '/rest/v1/rpc/record_recording_media_verification'


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *_):
        pass

    def do_HEAD(self):
        self.respond()

    def do_GET(self):
        self.respond()

    def do_POST(self):
        self.respond()

    def respond(self):
        server, mode = self.server, self.server.mode
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        server.calls.append((self.command, self.path, dict(self.headers), body))
        count = sum(1 for method, path, _, _ in server.calls if method == self.command and path == self.path)
        data, status = b'', 200
        headers = {'Content-Type': 'application/json'}
        if mode == 'slow_all':
            time.sleep(0.65)
        if self.path == VERIFY_RPC:
            payload = json.loads(body)
            previous = server.receipts.get(payload['p_id'])
            if mode == 'receipt_stale' or payload['p_evidence'] != server.evidence or (previous and previous != payload):
                status = 409
            elif mode == 'receipt_error':
                status = 503
            else:
                server.receipts[payload['p_id']] = payload
            result = {'id': payload['p_id'], 'revision': payload['p_revision'],
                      'profile': payload['p_profile'], 'sha256': payload['p_sha256']}
            if mode == 'receipt_wrong':
                result['sha256'] = '0' * 64
            if mode == 'receipt_drop':
                self.close_connection = True
                self.connection.close()
                return
            data = json.dumps(result).encode()
        elif self.path == RPC:
            record = dict(server.evidence)
            if mode == 'missing':
                record = None
            elif mode == 'foreign':
                record['job_id'] = '22222222-2222-2222-2222-222222222222'
            elif mode == 'extra_field':
                record['location'] = 'https://untrusted.invalid/file'
            elif mode == 'numeric_bytes':
                record['bytes'] = int(record['bytes'])
            elif mode == 'stale' and count == 2:
                record = None
            elif mode == 'changed_evidence' and count == 2:
                record['prefix_sha256'] = 'b' * 64
            data = json.dumps(record).encode()
            if mode == 'rpc_error':
                status = 500
            if mode == 'large_json':
                data = b' ' * 17000 + data
            if mode == 'duplicate_json':
                data = data[:-1] + b',"bytes":"24"}'
        elif self.path == BUCKET:
            public = mode == 'public' or (mode == 'public_after' and count == 2)
            data = json.dumps({'id': 'lecture-recordings', 'public': public}).encode()
            if mode == 'duplicate_bucket':
                data = b'{"id":"lecture-recordings","public":true,"public":false}'
        elif self.path == OBJECT:
            data = server.media
            headers = {'Content-Type': 'video/mp4', 'ETag': server.evidence['etag']}
            if mode == 'head_etag' or (mode == 'final_etag' and self.command == 'HEAD' and count == 2):
                headers['ETag'] = '"changed"'
            if self.command == 'GET':
                if mode in ['redirect', 'precondition', 'denied']:
                    status = {'redirect': 302, 'precondition': 412, 'denied': 403}[mode]
                    headers['Location'] = 'https://untrusted.invalid/file'
                if mode == 'get_etag':
                    headers['ETag'] = '"changed"'
                if mode == 'mime':
                    headers['Content-Type'] = 'text/html'
                if mode == 'gzip':
                    headers['Content-Encoding'] = 'gzip'
                if mode == 'range':
                    headers['Content-Range'] = 'bytes 0-10/11'
                if mode == 'prefix':
                    data = b'x' + data[1:]
                if mode == 'cancel_body':
                    server.body_started.set()
        else:
            status = 404
        headers['Content-Length'] = str(len(data))
        if self.path == OBJECT and mode == 'size':
            headers['Content-Length'] = str(len(data) + 1)
        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        if self.path == OBJECT and self.command == 'GET' and mode == 'duplicate_length':
            self.send_header('Content-Length', headers['Content-Length'])
        self.send_header('Connection', 'close')
        self.end_headers()
        self.close_connection = True
        if self.command != 'HEAD':
            if self.path == OBJECT and mode == 'stall':
                time.sleep(1.5)
            if self.path == OBJECT and mode == 'truncated':
                data = data[:-100]
            try:
                if self.path == OBJECT and mode == 'small_chunks':
                    for offset in range(0, len(data), 1024):
                        self.wfile.write(data[offset:offset+1024])
                else:
                    self.wfile.write(data)
            except OSError:
                pass


class QuietServer(ThreadingHTTPServer):
    def handle_error(self, *_):
        pass


class RecordingSource(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixtures.RecordingMedia.setUpClass.__func__(cls)
        cert, key = cls.root / 'cert.pem', cls.root / 'key.pem'
        subprocess.run(['/usr/bin/openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
                        '-keyout', str(key), '-out', str(cert), '-days', '1', '-subj', '/CN=localhost',
                        '-addext', 'subjectAltName=IP:127.0.0.1'], check=True, capture_output=True, timeout=15)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        cls.server = QuietServer(('127.0.0.1', 0), getattr(cls, 'handler', Handler))
        cls.server.socket = context.wrap_socket(cls.server.socket, server_side=True)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.addClassCleanup(cls.stop_server)
        cls.client_tls = ssl.create_default_context(cafile=str(cert))
        cls.url = 'https://127.0.0.1:' + str(cls.server.server_port)

    @classmethod
    def stop_server(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def setUp(self):
        self.server.mode = 'ok'
        self.server.calls = []
        self.server.receipts = {}
        self.server.body_started = threading.Event()
        self.server.media = (self.root / 'av.mp4').read_bytes()
        self.server.evidence = asdict(fixtures.evidence(self.root / 'av.mp4'))
        self.config = source.SourceConfig(self.url, 'synthetic-service-key', enabled=True)

    def connection(self, host, port, **kwargs):
        return http.client.HTTPSConnection(host, port, context=self.client_tls, **kwargs)

    def download(self, **kwargs):
        return source.download_recording_source(fixtures.JOB, 2, self.config, fixtures.LIMITS,
                                               connection_factory=self.connection, **kwargs)

    def reject(self, mode):
        self.server.mode = mode
        self.server.calls = []
        real, directories = tempfile.TemporaryDirectory, []
        def track(*args, **kwargs):
            directory = real(*args, **kwargs)
            directories.append(Path(directory.name))
            return directory
        with patch.object(source.tempfile, 'TemporaryDirectory', side_effect=track):
            with self.assertRaisesRegex(source.SourceError, '^Recording source unavailable$'):
                with self.download():
                    self.fail('Invalid source accepted')
        self.assertTrue(directories)
        self.assertTrue(all(not p.exists() for p in directories))

    def test_authenticated_conditional_download_feeds_real_decoder(self):
        with self.download() as downloaded:
            target = downloaded.path
            self.assertEqual(target.read_bytes(), self.server.media)
            self.assertEqual(target.stat().st_mode & 0o777, 0o400)
            self.assertEqual(target.parent.stat().st_mode & 0o777, 0o700)
            with verify_recording(target, downloaded.evidence, fixtures.LIMITS) as verified:
                self.assertEqual(verified.sha256, hashlib.sha256(self.server.media).hexdigest())
                self.assertEqual(verified.decoded_frames, 10)
                self.assertEqual(verified.audio_codec, 'aac')
        self.assertFalse(target.parent.exists())
        self.assertEqual([(m, p) for m, p, _, _ in self.server.calls],
                         [('POST', RPC), ('GET', BUCKET), ('HEAD', OBJECT), ('GET', OBJECT),
                          ('HEAD', OBJECT), ('GET', BUCKET), ('POST', RPC)])
        for method, path, headers, body in self.server.calls:
            self.assertEqual(headers['Authorization'], 'Bearer synthetic-service-key')
            self.assertEqual(headers['apikey'], 'synthetic-service-key')
            self.assertEqual(headers['Accept-Encoding'], 'identity')
            if path == OBJECT:
                self.assertEqual(headers['If-Match'], '"v1"')
            if path == RPC:
                self.assertEqual(json.loads(body), {'p_id': fixtures.JOB, 'p_revision': 2})

    def test_disabled_or_invalid_configuration_never_sends_credentials(self):
        configurations = [replace(self.config, enabled=False), replace(self.config, service_key=''),
                          replace(self.config, service_key='bad\nkey')]
        configurations += [replace(self.config, url=url) for url in
                           ['http://example.test', 'https://user:pass@example.test',
                            'https://example.test/path', 'https://example.test/?x=1',
                            'https://example.test/#fragment', 'https://example.test\n']]
        for config in configurations:
            with self.subTest(url=config.url), patch.object(source.http.client, 'HTTPSConnection') as network:
                with self.assertRaises(source.SourceError):
                    with source.download_recording_source(fixtures.JOB, 2, config, fixtures.LIMITS,
                                                          connection_factory=network):
                        self.fail('Invalid configuration accepted')
                network.assert_not_called()
        self.assertNotIn('synthetic-service-key', repr(self.config))

    def test_streamed_chunks_feed_verifier_without_losing_bytes(self):
        # A valid padding box makes the actual MP4 larger than the read buffer.
        self.server.media += (100008).to_bytes(4, 'big') + b'free' + b'\x00' * 100000
        self.server.evidence['bytes'] = str(len(self.server.media))
        self.server.mode = 'small_chunks'
        with self.download() as downloaded:
            self.assertEqual(downloaded.path.read_bytes(), self.server.media)
            with verify_recording(downloaded.path, downloaded.evidence, fixtures.LIMITS) as verified:
                self.assertEqual(verified.sha256, hashlib.sha256(self.server.media).hexdigest())

    def test_invalid_job_or_revision_never_calls_transport(self):
        for job, revision in [(fixtures.JOB+'\n', 2), (fixtures.JOB, True), (fixtures.JOB, -1)]:
            with self.subTest(job=job, revision=revision), patch.object(source.http.client, 'HTTPSConnection') as network:
                with self.assertRaises(source.SourceError):
                    with source.download_recording_source(job, revision, self.config, fixtures.LIMITS,
                                                          connection_factory=network):
                        self.fail('Invalid job accepted')
                network.assert_not_called()

    def test_missing_foreign_or_invalid_evidence_prevents_storage_read(self):
        for mode in ['missing', 'foreign', 'extra_field', 'numeric_bytes', 'duplicate_json', 'large_json', 'rpc_error']:
            with self.subTest(mode=mode):
                self.reject(mode)
                self.assertEqual(len(self.server.calls), 1)

    def test_bucket_must_be_private_before_and_after(self):
        for mode in ['public', 'public_after', 'duplicate_bucket']:
            with self.subTest(mode=mode):
                self.reject(mode)

    def test_metadata_must_match_at_head_download_and_final_head(self):
        for mode in ['head_etag', 'get_etag', 'final_etag', 'size', 'mime', 'gzip', 'range', 'duplicate_length']:
            with self.subTest(mode=mode):
                self.reject(mode)

    def test_redirect_error_or_failed_precondition_never_retries(self):
        for mode in ['redirect', 'precondition', 'denied']:
            with self.subTest(mode=mode):
                self.reject(mode)
                self.assertEqual(sum(m == 'GET' and p == OBJECT for m, p, _, _ in self.server.calls), 1)
                self.assertTrue(all(p in [RPC, BUCKET, OBJECT] for _, p, _, _ in self.server.calls))

    def test_short_or_wrong_prefix_body_never_yields_source(self):
        for mode in ['truncated', 'prefix']:
            with self.subTest(mode=mode):
                self.reject(mode)

    def test_final_persisted_evidence_must_still_match(self):
        for mode in ['stale', 'changed_evidence']:
            with self.subTest(mode=mode):
                self.reject(mode)

    def test_size_limit_prevents_storage_requests(self):
        with self.assertRaises(source.SourceError):
            with source.download_recording_source(fixtures.JOB, 2, self.config,
                                                  replace(fixtures.LIMITS, max_bytes=24),
                                                  connection_factory=self.connection):
                self.fail('Oversized source accepted')
        self.assertEqual(len(self.server.calls), 1)

    def test_stalled_read_is_bounded_and_not_retried(self):
        started = time.monotonic()
        self.reject('stall')
        self.assertLess(time.monotonic() - started, 3)
        self.assertEqual(sum(m == 'GET' and p == OBJECT for m, p, _, _ in self.server.calls), 1)

    def test_total_deadline_spans_requests(self):
        self.server.mode = 'slow_all'
        started = time.monotonic()
        with self.assertRaises(source.SourceError):
            with source.download_recording_source(fixtures.JOB, 2, self.config,
                                                  replace(fixtures.LIMITS, timeout_seconds=1),
                                                  connection_factory=self.connection):
                self.fail('Late source accepted')
        self.assertLess(time.monotonic() - started, 3)

    def test_cancellation_prevents_following_requests(self):
        with self.assertRaises(source.SourceError):
            with self.download(cancelled=lambda: True):
                self.fail('Cancelled source accepted')
        self.assertEqual(self.server.calls, [])
        self.server.mode = 'cancel_body'
        with self.assertRaises(source.SourceError):
            with self.download(cancelled=self.server.body_started.is_set):
                self.fail('Cancelled transfer accepted')
        self.assertEqual(sum(m == 'HEAD' for m, _, _, _ in self.server.calls), 1)

    def test_tls_certificate_validation_is_not_disabled_by_default(self):
        with self.assertRaises(source.SourceError):
            with source.download_recording_source(fixtures.JOB, 2, self.config, fixtures.LIMITS):
                self.fail('Untrusted certificate accepted')
        self.assertEqual(self.server.calls, [])

    def test_consumer_error_is_preserved_and_temporary_source_removed(self):
        with self.assertRaisesRegex(RuntimeError, 'consumer error'):
            with self.download() as downloaded:
                target = downloaded.path
                raise RuntimeError('consumer error')
        self.assertFalse(target.parent.exists())


if __name__ == '__main__':
    unittest.main()
