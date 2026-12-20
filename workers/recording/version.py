"""Pin, fully read and persist a versioned candidate; never publish or enable versioning."""
from dataclasses import asdict, dataclass, replace
import hashlib
import http.client
import re
import time

from .receipt import _summary
from .source import SourceConfig, _Client, _header, _metadata
from .stored import BUCKET, _current, _key
from .verify import Limits, VerifiedRecording, _UUID

WRITER = '/rest/v1/rpc/record_recording_version_binding'


class VersionError(Exception):
    """Generic error; a failed write acknowledgement can follow a committed binding."""


@dataclass(frozen=True)
class VersionBinding:
    id: str
    revision: int
    bucket: str
    object_key: str
    bytes: str
    sha256: str
    object_id: str
    version_id: str
    etag: str


def _bucket(client):
    result = client.json('GET', '/storage/v1/bucket/' + BUCKET)
    if (not isinstance(result, dict) or result.get('id') != BUCKET
            or result.get('public') is not False or result.get('versioning_status') != 'ENABLED'):
        raise VersionError()


def _info(client, path, recording, expected_version=None):
    result = client.json('GET', path)
    if (not isinstance(result, dict) or result.get('bucket_id') != BUCKET
            or result.get('name') != _key(recording) or result.get('is_versioned') is not True
            or result.get('is_delete_marker') is not False
            or not isinstance(result.get('id'), str) or not re.fullmatch(_UUID, result['id'])
            or not isinstance(result.get('version'), str) or not re.fullmatch(_UUID, result['version'])
            or type(result.get('size')) is not int or result['size'] != int(recording.evidence.bytes)
            or result.get('content_type') != 'video/mp4'
            or (expected_version is not None and result['version'] != expected_version)):
        raise VersionError()
    return result['id'], result['version']


def bind_recording_version(recording: VerifiedRecording, config: SourceConfig, limits: Limits,
                           *, enabled=False, version_id=None, cancelled=lambda: False,
                           connection_factory=http.client.HTTPSConnection) -> VersionBinding:
    """Opt-in service write after full fixed-version readback; no upload or fallback.

    An explicit version_id allows reconciliation of a noncurrent version. Otherwise
    discover the current version once, then pin all further Storage requests to it.
    This trusts Storage's version semantics; permanent deletion/retention is separate.
    """
    try:
        _summary(recording, limits)
        if enabled is not True or (version_id is not None and
                (not isinstance(version_id, str) or not re.fullmatch(_UUID, version_id))):
            raise VersionError()
        client = _Client(config, time.monotonic() + limits.timeout_seconds, cancelled, connection_factory)
        verification = _current(client, recording, limits)
        _bucket(client)
        key = _key(recording)
        info_path = '/storage/v1/object/info/' + BUCKET + '/' + key
        if version_id is None:
            object_id, version_id = _info(client, info_path, recording)
        else:
            object_id, version_id = _info(client, info_path + '?versionId=' + version_id, recording, version_id)
        query = '?versionId=' + version_id
        pinned_info = info_path + query
        identity = (object_id, version_id)
        if _info(client, pinned_info, recording, version_id) != identity:
            raise VersionError()
        path = '/storage/v1/object/' + BUCKET + '/' + key + query
        with client.request('HEAD', path) as response:
            etag = _header(response, 'ETag')
            if not isinstance(etag, str) or not re.fullmatch(r'"[\x21\x23-\x7e]{1,512}"', etag):
                raise VersionError()
            evidence = replace(recording.evidence, etag=etag)
            _metadata(response, evidence)
        total, digest = 0, hashlib.sha256()
        with client.request('GET', path, headers={'If-Match': etag}) as response:
            _metadata(response, evidence)
            for chunk in client.chunks(response, int(evidence.bytes)):
                total += len(chunk); digest.update(chunk)
        if total != int(evidence.bytes) or digest.hexdigest() != recording.sha256:
            raise VersionError()
        with client.request('HEAD', path, headers={'If-Match': etag}) as response:
            _metadata(response, evidence)
        if _info(client, pinned_info, recording, version_id) != identity:
            raise VersionError()
        _bucket(client)
        if _current(client, recording, limits) != verification:
            raise VersionError()
        expected = VersionBinding(evidence.job_id, evidence.revision, BUCKET, key, evidence.bytes,
                                  recording.sha256, object_id, version_id, etag)
        result = client.json('POST', WRITER, {
            'p_id': evidence.job_id, 'p_revision': evidence.revision,
            'p_evidence': asdict(recording.evidence), 'p_verification': verification,
            'p_object_id': object_id, 'p_version_id': version_id, 'p_etag': etag,
        })
        if not isinstance(result, dict) or result != asdict(expected) or type(result.get('revision')) is not int:
            raise VersionError()
        return expected
    except Exception:
        raise VersionError('Recording version binding unavailable') from None
