"""Create-only candidate upload and full readback, not immutable-storage certification."""
from dataclasses import dataclass, replace
import hashlib
import http.client
import os
import re
import time

from .receipt import PROFILE, _snapshot, _summary
from .source import SourceConfig, _Client, _header, _metadata
from .verify import Limits, VerifiedRecording, _fingerprint

BUCKET = 'lecture-recordings'
READER = '/rest/v1/rpc/recording_media_verification'


class StoredError(Exception):
    """An upload may already exist after failure; never retry or delete automatically."""


@dataclass(frozen=True)
class StoredObservation:
    job_id: str
    revision: int
    object_key: str
    bytes: str
    sha256: str
    etag: str


def _key(recording):
    return 'verified/' + recording.evidence.job_id + '/' + recording.sha256 + '.mp4'


def _current(client, recording, limits):
    e = recording.evidence
    if client.evidence(e.job_id, e.revision, limits) != e:
        raise StoredError()
    receipt = client.json('POST', READER, {'p_id': e.job_id, 'p_revision': e.revision})
    expected = dict(id=e.job_id, revision=e.revision, profile=PROFILE, sha256=recording.sha256,
                    bytes=e.bytes, measured_duration_ns=str(recording.measured_duration_ns),
                    decoded_frames=str(recording.decoded_frames), width=recording.width,
                    height=recording.height, audio_codec=recording.audio_codec)
    if (not isinstance(receipt, dict) or receipt != expected
            or any(type(receipt.get(k)) is not int for k in ('revision', 'width', 'height'))):
        raise StoredError()
    return receipt


def _stream(snapshot, recording, client, before):
    if _fingerprint(before) != _fingerprint(os.fstat(snapshot.fileno())):
        raise StoredError()
    total, digest = 0, hashlib.sha256()
    size = int(recording.evidence.bytes)
    while total < size:
        client.check()
        chunk = snapshot.read(min(65536, size - total))
        if not chunk:
            raise StoredError()
        total += len(chunk)
        digest.update(chunk)
        yield chunk
    client.check()
    if (snapshot.read(1) or digest.hexdigest() != recording.sha256
            or _fingerprint(before) != _fingerprint(os.fstat(snapshot.fileno()))):
        raise StoredError()


def _inspect(client, recording, limits):
    _current(client, recording, limits)
    client.private_bucket()
    path = '/storage/v1/object/' + BUCKET + '/' + _key(recording)
    with client.request('HEAD', path) as response:
        etag = _header(response, 'ETag')
        if not isinstance(etag, str) or not re.fullmatch(r'"[\x21\x23-\x7e]{1,512}"', etag):
            raise StoredError()
        observed = replace(recording.evidence, etag=etag)
        _metadata(response, observed)
    digest, total = hashlib.sha256(), 0
    with client.request('GET', path, headers={'If-Match': etag}) as response:
        _metadata(response, observed)
        for chunk in client.chunks(response, int(observed.bytes)):
            total += len(chunk)
            digest.update(chunk)
    if total != int(observed.bytes) or digest.hexdigest() != recording.sha256:
        raise StoredError()
    with client.request('HEAD', path, headers={'If-Match': etag}) as response:
        _metadata(response, observed)
    client.private_bucket()
    _current(client, recording, limits)
    client.check()
    return StoredObservation(observed.job_id, observed.revision, _key(recording),
                             observed.bytes, recording.sha256, etag)


def inspect_stored_recording(recording: VerifiedRecording, config: SourceConfig, limits: Limits,
                             *, cancelled=lambda: False,
                             connection_factory=http.client.HTTPSConnection) -> StoredObservation:
    """Explicit read-only reconciliation; no local file or automatic upload is needed.

    Only accept a trusted decoder summary, checked against current persisted evidence.
    The result describes bytes observed now, not permanent immutability or readiness.
    """
    try:
        _summary(recording, limits)
        client = _Client(config, time.monotonic() + limits.timeout_seconds, cancelled, connection_factory)
        return _inspect(client, recording, limits)
    except Exception:
        raise StoredError('Stored recording unavailable') from None


def upload_verified_recording(recording: VerifiedRecording, config: SourceConfig, limits: Limits,
                              *, enabled=False, cancelled=lambda: False,
                              connection_factory=http.client.HTTPSConnection) -> StoredObservation:
    """Explicit opt-in create-only POST, then full readback. Use inside verifier context.

    Does not overwrite, delete, follow redirects, retry or finalize catalog entries.
    A lost acknowledgement can leave a candidate: reconcile explicitly with inspect.
    """
    try:
        size = _summary(recording, limits)
        if enabled is not True or size > 5000000000:
            raise StoredError()
        deadline = time.monotonic() + limits.timeout_seconds
        client = _Client(config, deadline, cancelled, connection_factory)
        # Open, validate and retain one descriptor through streaming; never reopen the original.
        with _snapshot(recording, limits, deadline, cancelled) as snapshot:
            before = os.fstat(snapshot.fileno())
            _current(client, recording, limits)
            client.private_bucket()
            if _fingerprint(before) != _fingerprint(os.fstat(snapshot.fileno())):
                raise StoredError()
            path = '/storage/v1/object/' + BUCKET + '/' + _key(recording)
            headers = {'Content-Type': 'video/mp4', 'Content-Length': str(size),
                       'x-upsert': 'false', 'Cache-Control': 'no-store'}
            with client.request('POST', path, _stream(snapshot, recording, client, before), headers) as response:
                ack = client.response_json(response)
                if not isinstance(ack, dict) or ack.get('Key') != BUCKET + '/' + _key(recording):
                    raise StoredError()
        return _inspect(client, recording, limits)
    except Exception:
        raise StoredError('Stored recording unavailable') from None
