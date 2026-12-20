"""Trusted transfer stage: download the observed private object, never mark ready.

Keep the networked transfer process separate from the isolated decoder at deployment.
This library consumes only a configured HTTPS origin, never an object-supplied URL.
"""
from contextlib import contextmanager
from dataclasses import dataclass, field
import hashlib
import http.client
import json
from pathlib import Path
import re
import tempfile
import time
from typing import Callable, Iterator
from urllib.parse import urlsplit

from .verify import Evidence, Limits, _UUID, _check, _validate


class SourceError(Exception):
    """Generic failure; credentials, provider diagnostics and source URLs stay private."""


@dataclass(frozen=True)
class SourceConfig:
    url: str
    service_key: str = field(repr=False)
    enabled: bool = False


@dataclass(frozen=True)
class DownloadedRecording:
    evidence: Evidence
    path: Path  # Private, temporary; this is not a verified/ready media receipt.


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise SourceError()
        result[key] = value
    return result


def _header(response, name):
    values = response.headers.get_all(name, [])
    if len(values) > 1:
        raise SourceError()
    return values[0] if values else None


class _Client:
    def __init__(self, config, deadline, cancelled, connection_factory):
        url = urlsplit(config.url)
        if (config.enabled is not True or not re.fullmatch(r'[!-~]+', config.url)
                or url.scheme != 'https' or not url.hostname
                or not re.fullmatch(r'[A-Za-z0-9.-]+', url.hostname)
                or url.username is not None or url.password is not None
                or url.path not in ('', '/') or url.query or url.fragment
                or (url.port is not None and not 1 <= url.port <= 65535)
                or not re.fullmatch(r'[!-~]+', config.service_key)):
            raise SourceError()
        self.host, self.port = url.hostname, url.port or 443
        self.headers = {'apikey': config.service_key, 'Authorization': 'Bearer ' + config.service_key,
                        'Accept-Encoding': 'identity', 'Connection': 'close'}
        self.deadline, self.cancelled, self.factory = deadline, cancelled, connection_factory

    def check(self):
        _check(self.deadline, self.cancelled)

    @contextmanager
    def request(self, method, path, body=None, headers=None):
        self.check()
        # TLS validation is enabled by HTTPSConnection. No proxy, redirect or retry.
        connection = self.factory(self.host, self.port,
                                  timeout=min(1.0, self.deadline - time.monotonic()))
        try:
            connection.request(method, path, body=body, headers={**self.headers, **(headers or {})})
            response = connection.getresponse()
            try:
                self.check()
                if response.status != 200:
                    raise SourceError()
                yield response
            finally:
                response.close()
        finally:
            connection.close()

    def chunks(self, response, limit):
        total = 0
        while True:
            self.check()
            chunk = response.read1(min(65536, limit - total + 1))
            self.check()
            if not chunk:
                break
            total += len(chunk)
            if total > limit:
                raise SourceError()
            yield chunk

    def json(self, method, path, args=None):
        body = None if args is None else json.dumps(args).encode('ascii')
        with self.request(method, path, body, {'Content-Type': 'application/json'}) as response:
            return self.response_json(response)

    def response_json(self, response):
        length, encoding = _header(response, 'Content-Length'), _header(response, 'Transfer-Encoding')
        if ((_header(response, 'Content-Type') or '').split(';')[0] != 'application/json'
                or _header(response, 'Content-Encoding') not in (None, 'identity')
                or encoding not in (None, 'chunked') or (encoding is not None and length is not None)):
            raise SourceError()
        raw = b''.join(self.chunks(response, 16384))
        if length is not None and length != str(len(raw)):
            raise SourceError()
        return json.loads(raw, object_pairs_hook=_unique_object)

    def evidence(self, job_id, revision, limits):
        raw = self.json('POST', '/rest/v1/rpc/recording_output_evidence',
                        {'p_id': job_id, 'p_revision': revision})
        if not isinstance(raw, dict) or set(raw) != set(Evidence.__dataclass_fields__):
            raise SourceError()
        result = Evidence(**raw)
        _validate(result, limits)
        if result.job_id != job_id or result.revision != revision:
            raise SourceError()
        return result

    def private_bucket(self):
        bucket = self.json('GET', '/storage/v1/bucket/lecture-recordings')
        if not isinstance(bucket, dict) or bucket.get('id') != 'lecture-recordings' or bucket.get('public') is not False:
            raise SourceError()


def _metadata(response, evidence):
    if (_header(response, 'Content-Length') != evidence.bytes
            or _header(response, 'ETag') != evidence.etag
            or (_header(response, 'Content-Type') or '').split(';')[0] != 'video/mp4'
            or _header(response, 'Content-Encoding') not in (None, 'identity')
            or _header(response, 'Transfer-Encoding') is not None
            or _header(response, 'Content-Range') is not None):
        raise SourceError()


@contextmanager
def download_recording_source(job_id: str, revision: int, config: SourceConfig, limits: Limits,
                              *, cancelled: Callable[[], bool] = lambda: False,
                              connection_factory=http.client.HTTPSConnection) -> Iterator[DownloadedRecording]:
    """Yield a private source with evidence read from the service-only database RPC.

    No consumer-supplied URL/evidence. I/O timeouts are <=1s and the deadline is
    checked between I/O calls; a deployment watchdog must also bound OS DNS stalls.
    The decoder consumes this path/evidence and creates its own verified snapshot.
    """
    with tempfile.TemporaryDirectory(prefix='yhub-recording-source-') as directory:
        try:
            if (not re.fullmatch(_UUID, job_id) or type(revision) is not int
                    or not 0 <= revision <= 2147483647
                    or type(limits.timeout_seconds) is not int or limits.timeout_seconds < 1):
                raise SourceError()
            client = _Client(config, time.monotonic() + limits.timeout_seconds, cancelled, connection_factory)
            evidence = client.evidence(job_id, revision, limits)
            size = int(evidence.bytes)
            path = '/storage/v1/object/lecture-recordings/' + evidence.object_key
            condition = {'If-Match': evidence.etag}
            client.private_bucket()
            with client.request('HEAD', path, headers=condition) as response:
                _metadata(response, evidence)
            target = Path(directory) / 'source.mp4'
            first, total = bytearray(), 0
            with client.request('GET', path, headers=condition) as response:
                _metadata(response, evidence)
                with target.open('xb') as output:
                    for chunk in client.chunks(response, size):
                        if len(first) < 4096:
                            first.extend(chunk[:4096 - len(first)])
                        total += len(chunk)
                        output.write(chunk)
            if total != size or hashlib.sha256(first).hexdigest() != evidence.prefix_sha256:
                raise SourceError()
            with client.request('HEAD', path, headers=condition) as response:
                _metadata(response, evidence)
            client.private_bucket()
            if client.evidence(job_id, revision, limits) != evidence:
                raise SourceError()
            client.check()
            target.chmod(0o400)
            result = DownloadedRecording(evidence, target)
        except Exception:
            raise SourceError('Recording source unavailable') from None
        yield result
