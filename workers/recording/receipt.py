"""Persist trusted local-decoder evidence; never upload or mark a catalog ready."""
from contextlib import contextmanager
from dataclasses import asdict
import hashlib
import http.client
import os
import re
import stat
import time
from typing import Callable

from .source import SourceConfig, _Client
from .verify import Limits, VerifiedRecording, _MAX_INT64, _check, _fingerprint, _validate

PROFILE = 'mp4-h264-aac-v1'


class ReceiptError(Exception):
    """No local paths, service credentials or remote diagnostics in public errors."""


def _summary(recording, limits):
    size, expected_duration = _validate(recording.evidence, limits)
    duration, frames = recording.measured_duration_ns, recording.decoded_frames
    width, height = recording.width, recording.height
    if (not re.fullmatch(r'[0-9a-f]{64}', recording.sha256)
            or any(type(v) is not int or not 0 < v <= _MAX_INT64 for v in (duration, frames))
            or any(type(v) is not int or not 0 < v <= 2147483647 for v in (width, height))
            or duration > limits.max_duration_ns or width * height > limits.max_pixels
            or abs(duration - expected_duration) > limits.duration_tolerance_ns
            or frames * 1000000000 > limits.max_fps * duration
            or recording.audio_codec not in (None, 'aac')):
        raise ReceiptError()
    return size


@contextmanager
def _snapshot(recording, limits, deadline, cancelled):
    size = _summary(recording, limits)
    evidence = recording.evidence
    _check(deadline, cancelled)
    fd = os.open(recording.path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    digest, prefix, total = hashlib.sha256(), bytearray(), 0
    with os.fdopen(fd, 'rb') as snapshot:
        before = os.fstat(snapshot.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_size != size:
            raise ReceiptError()
        while True:
            _check(deadline, cancelled)
            chunk = snapshot.read(min(1024 * 1024, size - total + 1))
            if not chunk:
                break
            total += len(chunk)
            if total > size:
                raise ReceiptError()
            if len(prefix) < 4096:
                prefix.extend(chunk[:4096 - len(prefix)])
            digest.update(chunk)
        if (total != size or _fingerprint(before) != _fingerprint(os.fstat(snapshot.fileno()))
                or digest.hexdigest() != recording.sha256
                or hashlib.sha256(prefix).hexdigest() != evidence.prefix_sha256):
            raise ReceiptError()
        snapshot.seek(0)
        yield snapshot


def persist_media_verification(recording: VerifiedRecording, config: SourceConfig, limits: Limits,
                               *, cancelled: Callable[[], bool] = lambda: False,
                               connection_factory=http.client.HTTPSConnection) -> dict:
    """Use inside the verifier context. Rehash before a revision-fenced service write.

    No automatic retry: a lost acknowledgement may follow a committed write. An
    explicit retry with identical evidence is idempotent. This trusts the decoder
    process, not arbitrary externally constructed VerifiedRecording objects.
    """
    try:
        evidence = recording.evidence
        size, expected_duration = _validate(evidence, limits)
        deadline = time.monotonic() + limits.timeout_seconds
        client = _Client(config, deadline, cancelled, connection_factory)
        with _snapshot(recording, limits, deadline, cancelled):
            pass
        duration, frames = recording.measured_duration_ns, recording.decoded_frames
        width, height = recording.width, recording.height
        client.check()
        result = client.json('POST', '/rest/v1/rpc/record_recording_media_verification', {
            'p_id': evidence.job_id, 'p_revision': evidence.revision, 'p_evidence': asdict(evidence),
            'p_profile': PROFILE, 'p_sha256': recording.sha256,
            'p_duration_ns': str(duration), 'p_frames': str(frames),
            'p_width': width, 'p_height': height, 'p_audio_codec': recording.audio_codec,
        })
        expected = {'id': evidence.job_id, 'revision': evidence.revision,
                    'profile': PROFILE, 'sha256': recording.sha256}
        if (not isinstance(result, dict) or type(result.get('revision')) is not int or result != expected):
            raise ReceiptError()
        return expected
    except Exception:
        raise ReceiptError('Recording verification receipt unavailable') from None
