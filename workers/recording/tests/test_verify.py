"""Real locally encoded media; no network, provider, Storage or database access."""
from dataclasses import replace
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from recording import verify as media

JOB = '11111111-1111-1111-1111-111111111111'
LIMITS = media.Limits(max_bytes=2_000_000, max_duration_ns=2_000_000_000,
                      max_pixels=1920 * 1080, max_fps=60,
                      duration_tolerance_ns=150_000_000, timeout_seconds=10)


def evidence(path):
    data = path.read_bytes()
    return media.Evidence(JOB, 2, 'EG_test', JOB + '.mp4', str(len(data)),
                          '1000000000', '"v1"', hashlib.sha256(data[:4096]).hexdigest())


class RecordingMedia(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix='yhub-media-fixtures-')
        cls.root = Path(cls.temp.name)
        cls.addClassCleanup(cls.temp.cleanup)
        for name, codec, audio, video in [('av', 'libx264', True, True),
                                          ('video', 'libx264', False, True),
                                          ('unsupported', 'mpeg4', False, True),
                                          ('audio', 'libx264', True, False)]:
            args = ['/usr/bin/ffmpeg', '-nostdin', '-v', 'error', '-y']
            if video:
                args += ['-f', 'lavfi', '-i', 'testsrc2=size=64x48:rate=10']
            if audio:
                args += ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000']
            args += ['-t', '1', '-threads', '1']
            if video:
                args += ['-c:v', codec, '-pix_fmt', 'yuv420p']
            if audio:
                args += ['-c:a', 'aac']
            args += ['-movflags', '+faststart', str(cls.root / (name + '.mp4'))]
            subprocess.run(args, check=True, capture_output=True, timeout=15)

    def setUp(self):
        self.path = self.root / 'av.mp4'
        self.e = evidence(self.path)

    def reject(self, path=None, e=None, limits=LIMITS):
        with self.assertRaisesRegex(media.VerificationError, '^Recording media verification failed$'):
            with media.verify_recording(path or self.path, e or self.e, limits):
                self.fail('Invalid recording was accepted')

    def test_decodes_real_av_and_returns_full_digest_of_private_snapshot(self):
        data = self.path.read_bytes()
        with media.verify_recording(self.path, self.e, LIMITS) as result:
            target = result.path
            self.assertNotEqual(target, self.path)
            self.assertEqual(target.read_bytes(), data)
            self.assertEqual(result.sha256, hashlib.sha256(data).hexdigest())
            self.assertEqual(result.evidence, self.e)
            self.assertEqual(result.measured_duration_ns, 1_000_000_000)
            self.assertEqual((result.decoded_frames, result.width, result.height, result.audio_codec),
                             (10, 64, 48, 'aac'))
            self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o400)
            self.assertEqual(stat.S_IMODE(target.parent.stat().st_mode), 0o700)
        self.assertFalse(target.exists())
        self.assertFalse(target.parent.exists())
        self.assertEqual(self.path.read_bytes(), data)

    def test_video_only_is_supported(self):
        path = self.root / 'video.mp4'
        with media.verify_recording(path, evidence(path), LIMITS) as result:
            self.assertIsNone(result.audio_codec)
            self.assertEqual(result.decoded_frames, 10)

    def test_unsupported_codec_and_audio_only_are_rejected(self):
        for name in ['unsupported', 'audio']:
            with self.subTest(name=name):
                path = self.root / (name + '.mp4')
                self.reject(path, evidence(path))

    def test_size_prefix_and_scope_mismatch_rejected_before_decoder(self):
        for change in [dict(bytes=str(int(self.e.bytes) + 1)), dict(prefix_sha256='f' * 64),
                       dict(job_id=JOB + '\n'), dict(object_key='other.mp4'),
                       dict(provider_id='EG_test\n'), dict(revision=True), dict(revision=2147483648),
                       dict(duration_ns='01'), dict(etag='W/"v1"')]:
            with self.subTest(change=change), patch.object(media, '_run') as run:
                self.reject(e=replace(self.e, **change))
                run.assert_not_called()

    def test_resource_limits_and_invalid_limits_fail(self):
        for change in [dict(max_bytes=24), dict(max_duration_ns=500_000_000),
                       dict(max_pixels=100), dict(max_fps=5), dict(timeout_seconds=0),
                       dict(max_pixels=True), dict(duration_tolerance_ns=-1)]:
            with self.subTest(change=change):
                self.reject(limits=replace(LIMITS, **change))

    def test_duration_mismatch_rejected(self):
        self.reject(e=replace(self.e, duration_ns='1800000000'))

    def test_truncation_missing_container_and_trailing_data_rejected(self):
        data = self.path.read_bytes()
        for broken in [data[:-200], data[:32], data + b'junk', b'x' * len(data)]:
            with self.subTest(size=len(broken)):
                path = self.root / 'broken.mp4'
                path.write_bytes(broken)
                self.reject(path, evidence(path))

    def test_payload_corruption_with_matching_evidence_rejected(self):
        data = bytearray(self.path.read_bytes())
        start = data.index(b'mdat') + 4
        data[start:] = b'\x00' * (len(data) - start)
        path = self.root / 'corrupt.mp4'
        path.write_bytes(data)
        self.reject(path, evidence(path))

    def test_symlink_directory_fifo_and_missing_sources_fail_without_hanging(self):
        link = self.root / 'link.mp4'
        link.symlink_to(self.path)
        fifo = self.root / 'pipe.mp4'
        os.mkfifo(fifo)
        for path in [link, self.root, fifo, self.root / 'missing.mp4']:
            with self.subTest(path=path.name):
                self.reject(path)

    def test_cancellation_before_copy_starts_no_decoder(self):
        with patch.object(media, '_run') as run:
            with self.assertRaises(media.VerificationError):
                with media.verify_recording(self.path, self.e, LIMITS, cancelled=lambda: True):
                    self.fail('Cancelled recording accepted')
            run.assert_not_called()

    def test_consumer_exception_cleans_snapshot_and_is_not_relabelled(self):
        with self.assertRaisesRegex(RuntimeError, 'consumer failure'):
            with media.verify_recording(self.path, self.e, LIMITS) as result:
                target = result.path
                raise RuntimeError('consumer failure')
        self.assertFalse(target.parent.exists())

    def test_changing_source_after_verification_cannot_change_snapshot(self):
        path = self.root / 'mutable.mp4'
        path.write_bytes(self.path.read_bytes())
        with media.verify_recording(path, evidence(path), LIMITS) as result:
            path.write_bytes(b'replaced source')
            self.assertEqual(hashlib.sha256(result.path.read_bytes()).hexdigest(), result.sha256)

    def test_snapshot_tampering_after_decode_is_detected_and_cleaned(self):
        run = media._run
        targets = []
        def alter(args, deadline, cancelled):
            result = run(args, deadline, cancelled)
            if args[0].endswith('ffmpeg'):
                target = Path(args[args.index('-i') + 1])
                targets.append(target)
                data = bytearray(target.read_bytes())
                data[-1] ^= 1
                target.chmod(0o600)
                target.write_bytes(data)
            return result
        with patch.object(media, '_run', side_effect=alter):
            self.reject()
        self.assertFalse(targets[0].parent.exists())

    def test_incomplete_decode_progress_or_frame_mismatch_is_rejected(self):
        run = media._run
        for output in [b'frame=10\nout_time_us=1000000\nprogress=continue\n',
                       b'frame=9\nout_time_us=1000000\nprogress=end\n',
                       b'frame=10\nout_time_us=100000\nprogress=end\n']:
            def replace_progress(args, deadline, cancelled):
                return output if args[0].endswith('ffmpeg') else run(args, deadline, cancelled)
            with self.subTest(output=output), patch.object(media, '_run', side_effect=replace_progress):
                self.reject()

    def test_missing_decoder_is_generic_and_cleanup_is_guaranteed(self):
        targets = []
        def missing(args, *_):
            targets.append(Path(args[-1]))
            raise FileNotFoundError('/secret/provider/path')
        with patch.object(media, '_run', side_effect=missing):
            self.reject()
        self.assertFalse(targets[0].parent.exists())

    def test_invalid_stream_metadata_rejected_before_full_decode(self):
        run = media._run
        for case in ['extra_audio', 'subtitle', 'pixel_format', 'frame_count', 'zero_rate',
                     'nonfinite_duration', 'audio_channels']:
            calls = []
            def invalid_metadata(args, deadline, cancelled):
                calls.append(args[0])
                data = json.loads(run(args, deadline, cancelled))
                video = next(s for s in data['streams'] if s['codec_type'] == 'video')
                audio = next(s for s in data['streams'] if s['codec_type'] == 'audio')
                if case == 'extra_audio':
                    data['streams'].append(audio.copy())
                elif case == 'subtitle':
                    data['streams'].append({'codec_type': 'subtitle'})
                elif case == 'pixel_format':
                    video['pix_fmt'] = 'yuv444p'
                elif case == 'frame_count':
                    video['nb_frames'] = 'N/A'
                elif case == 'zero_rate':
                    video['avg_frame_rate'] = '0/0'
                elif case == 'nonfinite_duration':
                    data['format']['duration'] = 'NaN'
                else:
                    audio['channels'] = 3
                return json.dumps(data).encode()
            with self.subTest(case=case), patch.object(media, '_run', side_effect=invalid_metadata):
                self.reject()
                self.assertEqual(calls, ['/usr/bin/ffprobe'])


class ProcessBounds(unittest.TestCase):
    def run_child(self, program, seconds=2, cancelled=lambda: False):
        return media._run([sys.executable, '-c', program], time.monotonic() + seconds, cancelled)

    def test_success_and_environment_does_not_inherit_credentials(self):
        with patch.dict(os.environ, {'YHUB_TEST_SECRET': 'private'}):
            data = self.run_child("import os; print(os.environ.get('YHUB_TEST_SECRET', 'absent'))")
        self.assertEqual(data, b'absent\n')

    def test_nonzero_exit_or_stderr_rejected(self):
        for script in ["raise SystemExit(3)", "import sys; sys.stderr.write('decoder error')"]:
            with self.subTest(script=script), self.assertRaises(media.VerificationError):
                self.run_child(script)

    def test_both_output_streams_are_bounded(self):
        for stream in ['stdout', 'stderr']:
            with self.subTest(stream=stream), self.assertRaises(media.VerificationError):
                self.run_child(f"import sys; sys.{stream}.write('x' * 1000000)")

    def test_timeout_kills_running_child(self):
        start = time.monotonic()
        with self.assertRaises(media.VerificationError):
            self.run_child('import time; time.sleep(30)', seconds=0.2)
        self.assertLess(time.monotonic() - start, 3)

    def test_cancellation_kills_running_child(self):
        cancelled = threading.Event()
        timer = threading.Timer(0.2, cancelled.set)
        timer.start()
        try:
            with self.assertRaises(media.VerificationError):
                self.run_child('import time; time.sleep(30)', cancelled=cancelled.is_set)
        finally:
            timer.cancel()
            timer.join()

    def test_timeout_applies_after_child_closes_both_output_pipes(self):
        with self.assertRaises(media.VerificationError):
            self.run_child('import os,time; os.close(1); os.close(2); time.sleep(30)', seconds=0.2)


if __name__ == '__main__':
    unittest.main()
