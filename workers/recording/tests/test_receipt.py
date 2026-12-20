"""Actual generated-media/HTTPS receipt transport; SQL semantics tested separately."""
from contextlib import contextmanager
from dataclasses import asdict,replace
import json
import os
import unittest

from recording import receipt
from recording.verify import verify_recording
import test_source as transport
import test_verify as media


class MediaReceipt(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        transport.RecordingSource.setUpClass.__func__(cls)

    @classmethod
    def stop_server(cls):
        transport.RecordingSource.stop_server.__func__(cls)

    def setUp(self):
        transport.RecordingSource.setUp(self)

    connection = transport.RecordingSource.connection
    download = transport.RecordingSource.download

    @contextmanager
    def verified(self):
        with self.download() as downloaded:
            with verify_recording(downloaded.path, downloaded.evidence, media.LIMITS) as result:
                yield result

    def persist(self, recording, **kwargs):
        return receipt.persist_media_verification(recording, self.config, media.LIMITS,
                                                  connection_factory=self.connection, **kwargs)

    def writes(self):
        return [json.loads(body) for method,path,_,body in self.server.calls if path == transport.VERIFY_RPC]

    def test_download_decode_rehash_and_persist_scoped_receipt(self):
        with self.verified() as result:
            expected = {'id':media.JOB,'revision':2,'profile':receipt.PROFILE,'sha256':result.sha256}
            self.assertEqual(self.persist(result), expected)
            self.assertEqual(self.persist(result), expected)
            payload = self.writes()[0]
            self.assertEqual(payload, {'p_id':media.JOB,'p_revision':2,'p_evidence':asdict(result.evidence),
                                      'p_profile':receipt.PROFILE,'p_sha256':result.sha256,
                                      'p_duration_ns':'1000000000','p_frames':'10','p_width':64,'p_height':48,
                                      'p_audio_codec':'aac'})
            self.assertNotIn(str(result.path), json.dumps(payload))
            self.assertNotIn(self.config.service_key, json.dumps(payload))
        self.assertEqual(len(self.server.receipts), 1)

    def test_video_only_receipt_has_null_audio(self):
        path = self.root / 'video.mp4'
        e = media.evidence(path)
        self.server.evidence = asdict(e)
        with verify_recording(path, e, media.LIMITS) as result:
            self.persist(result)
            self.assertIsNone(self.writes()[0]['p_audio_codec'])

    def test_invalid_summary_or_digest_never_reaches_writer(self):
        with self.verified() as result:
            for change in [dict(sha256='G'*64),dict(sha256='a'*64),dict(measured_duration_ns=0),
                           dict(measured_duration_ns=1800000000),dict(decoded_frames=True),
                           dict(decoded_frames=200),dict(width=0),dict(height=2147483648),
                           dict(audio_codec='flac'),dict(evidence=replace(result.evidence,prefix_sha256='0'*64))]:
                with self.subTest(change=change), self.assertRaises(receipt.ReceiptError):
                    self.persist(replace(result, **change))
            self.assertEqual(self.writes(), [])

    def test_mutated_snapshot_is_rejected_before_write(self):
        with self.verified() as result:
            data = bytearray(result.path.read_bytes());data[-1] ^= 1
            result.path.chmod(0o600);result.path.write_bytes(data)
            with self.assertRaisesRegex(receipt.ReceiptError, '^Recording verification receipt unavailable$'):
                self.persist(result)
            self.assertEqual(self.writes(), [])

    def test_expired_snapshot_cannot_be_recorded(self):
        with self.verified() as result:
            pass
        with self.assertRaises(receipt.ReceiptError):
            self.persist(result)
        self.assertEqual(self.writes(), [])

    def test_symlink_fifo_and_directory_are_rejected(self):
        with self.verified() as result:
            link = result.path.parent / 'link';link.symlink_to(result.path)
            fifo = result.path.parent / 'fifo';os.mkfifo(fifo)
            for path in [link,fifo,result.path.parent]:
                with self.subTest(path=path.name), self.assertRaises(receipt.ReceiptError):
                    self.persist(replace(result,path=path))
            self.assertEqual(self.writes(), [])

    def test_disabled_configuration_and_cancellation_do_not_write(self):
        with self.verified() as result:
            with self.assertRaises(receipt.ReceiptError):
                receipt.persist_media_verification(result,replace(self.config,enabled=False),media.LIMITS,
                                                    connection_factory=self.connection)
            with self.assertRaises(receipt.ReceiptError):
                self.persist(result,cancelled=lambda:True)
            self.assertEqual(self.writes(), [])

    def test_stale_or_failed_write_never_retries(self):
        with self.verified() as result:
            for mode in ['receipt_stale','receipt_error']:
                self.server.calls=[];self.server.mode=mode
                with self.subTest(mode=mode), self.assertRaises(receipt.ReceiptError):
                    self.persist(result)
                self.assertEqual(len(self.writes()),1)

    def test_mismatched_acknowledgement_is_not_reported_as_success(self):
        with self.verified() as result:
            self.server.mode='receipt_wrong'
            with self.assertRaises(receipt.ReceiptError):
                self.persist(result)
            self.assertEqual(len(self.writes()),1)
            self.assertEqual(len(self.server.receipts),1)

    def test_lost_acknowledgement_requires_explicit_idempotent_retry(self):
        with self.verified() as result:
            self.server.mode='receipt_drop'
            with self.assertRaises(receipt.ReceiptError):
                self.persist(result)
            self.assertEqual(len(self.writes()),1)
            self.assertEqual(len(self.server.receipts),1)
            self.server.mode='ok'
            self.assertEqual(self.persist(result)['sha256'],result.sha256)
            self.assertEqual(len(self.writes()),2)
            self.assertEqual(len(self.server.receipts),1)

    def test_source_changed_after_decode_is_rejected_at_writer(self):
        with self.verified() as result:
            self.server.evidence={**self.server.evidence,'etag':'"new-source"'}
            with self.assertRaises(receipt.ReceiptError):
                self.persist(result)
            self.assertEqual(len(self.writes()),1)
            self.assertEqual(self.server.receipts,{})


if __name__ == '__main__':
    unittest.main()
