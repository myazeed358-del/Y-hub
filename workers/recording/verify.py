"""Verify a private local MP4 snapshot before any future immutable upload.

No network, database, upload or readiness operation is implemented here. Run in a
patched, isolated media worker with OS memory/CPU/disk limits, not an Edge Function.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from decimal import Decimal
from fractions import Fraction
import hashlib
import json
import os
from pathlib import Path
import re
import selectors
import signal
import stat
import subprocess
import tempfile
import time
from typing import Callable, Iterator


class VerificationError(Exception):
    """Generic failure without filenames, provider data or decoder diagnostics."""


@dataclass(frozen=True)
class Evidence:
    job_id: str
    revision: int
    provider_id: str
    object_key: str
    bytes: str
    duration_ns: str
    etag: str
    prefix_sha256: str


@dataclass(frozen=True)
class Limits:
    # Trusted deployment policy must provide bounds; these are not product quotas.
    max_bytes: int
    max_duration_ns: int
    max_pixels: int
    max_fps: int
    duration_tolerance_ns: int
    timeout_seconds: int


@dataclass(frozen=True)
class VerifiedRecording:
    evidence: Evidence
    path: Path  # Private snapshot, valid only inside the context manager.
    sha256: str
    measured_duration_ns: int
    decoded_frames: int
    width: int
    height: int
    audio_codec: str | None


_UUID = r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
_MAX_INT64 = 9223372036854775807
_OUTPUT_LIMIT = 65536


def _check(deadline: float, cancelled: Callable[[], bool]) -> None:
    if cancelled() or time.monotonic() >= deadline:
        raise VerificationError()


def _positive(value: str) -> int:
    if not isinstance(value, str) or not re.fullmatch(r'[1-9][0-9]{0,18}', value):
        raise VerificationError()
    result = int(value)
    if result > _MAX_INT64:
        raise VerificationError()
    return result


def _validate(e: Evidence, limits: Limits) -> tuple[int, int]:
    for key, value in vars(limits).items():
        if type(value) is not int or value < (0 if key == 'duration_tolerance_ns' else 1):
            raise VerificationError()
    if (not re.fullmatch(_UUID, e.job_id) or type(e.revision) is not int or not 0 <= e.revision <= 2147483647
            or not re.fullmatch(r'EG_[A-Za-z0-9_-]{1,128}', e.provider_id)
            or e.object_key != e.job_id + '.mp4'
            or not re.fullmatch(r'"[!#-~]{1,128}"', e.etag)
            or not re.fullmatch(r'[0-9a-f]{64}', e.prefix_sha256)):
        raise VerificationError()
    size, duration = _positive(e.bytes), _positive(e.duration_ns)
    if size < 24 or size > limits.max_bytes or duration > limits.max_duration_ns:
        raise VerificationError()
    return size, duration


def _run(args: list[str], deadline: float, cancelled: Callable[[], bool]) -> bytes:
    """Bound both pipes and wall time; never use a shell or inherit service secrets."""
    _check(deadline, cancelled)
    with subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, env={'LANG': 'C', 'LC_ALL': 'C'},
                          start_new_session=True) as child:
        try:
            output, errors = bytearray(), bytearray()
            with selectors.DefaultSelector() as selector:
                for pipe, target in [(child.stdout, output), (child.stderr, errors)]:
                    os.set_blocking(pipe.fileno(), False)
                    selector.register(pipe, selectors.EVENT_READ, target)
                while selector.get_map():
                    _check(deadline, cancelled)
                    for key, _ in selector.select(min(0.1, max(0, deadline - time.monotonic()))):
                        chunk = os.read(key.fileobj.fileno(), 8192)
                        if not chunk:
                            selector.unregister(key.fileobj)
                        else:
                            key.data.extend(chunk)
                            if len(output) + len(errors) > _OUTPUT_LIMIT:
                                raise VerificationError()
            while child.poll() is None:
                _check(deadline, cancelled)
                try:
                    child.wait(timeout=min(0.1, max(0.001, deadline - time.monotonic())))
                except subprocess.TimeoutExpired:
                    pass
            if child.returncode != 0 or errors:
                raise VerificationError()
            return bytes(output)
        except BaseException:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait()
            raise


def _fingerprint(info: os.stat_result) -> tuple:
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def _snapshot(source: Path, target: Path, size: int, prefix: str,
              deadline: float, cancelled: Callable[[], bool]) -> str:
    # NONBLOCK avoids hanging on a substituted FIFO before checking file type.
    fd = os.open(source, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as incoming:
        before = os.fstat(incoming.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_size != size:
            raise VerificationError()
        digest, total, first = hashlib.sha256(), 0, b''
        with target.open('xb') as outgoing:
            while True:
                _check(deadline, cancelled)
                chunk = incoming.read(min(1024 * 1024, size - total + 1))
                if not chunk:
                    break
                total += len(chunk)
                if total > size:
                    raise VerificationError()
                first = (first + chunk[:4096])[:4096] if len(first) < 4096 else first
                digest.update(chunk)
                outgoing.write(chunk)
        if (total != size or _fingerprint(before) != _fingerprint(os.fstat(incoming.fileno()))
                or hashlib.sha256(first).hexdigest() != prefix):
            raise VerificationError()
    target.chmod(0o400)
    return digest.hexdigest()


def _container(path: Path, size: int, deadline: float, cancelled: Callable[[], bool]) -> None:
    """Bounded top-level envelope check. Fragmented/encrypted layouts are unsupported."""
    counts: dict[bytes, int] = {}
    with path.open('rb') as stream:
        offset = 0
        while offset < size:
            _check(deadline, cancelled)
            stream.seek(offset)
            header = stream.read(8)
            if len(header) != 8:
                raise VerificationError()
            length, kind = int.from_bytes(header[:4], 'big'), header[4:]
            minimum = 8
            if length == 1:
                extended = stream.read(8)
                if len(extended) != 8:
                    raise VerificationError()
                length, minimum = int.from_bytes(extended, 'big'), 16
            elif length == 0 and kind == b'mdat':
                length = size - offset
            if (length < minimum or offset + length > size
                    or kind not in {b'ftyp', b'moov', b'mdat', b'free', b'skip', b'wide'}):
                raise VerificationError()
            counts[kind] = counts.get(kind, 0) + 1
            if offset == 0:
                if kind != b'ftyp' or minimum != 8 or length < 16 or length > 4096 or length % 4:
                    raise VerificationError()
                brands = stream.read(length - 8)
                compatible = [brands[:4]] + [brands[i:i + 4] for i in range(8, len(brands), 4)]
                if not any(b in {b'isom', b'iso2', b'mp41', b'mp42', b'avc1'} for b in compatible):
                    raise VerificationError()
            offset += length
    if counts.get(b'ftyp') != 1 or counts.get(b'moov') != 1 or not counts.get(b'mdat'):
        raise VerificationError()


def _duration(value: str) -> int:
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{1,10}(?:\.[0-9]{1,9})?', value):
        raise VerificationError()
    result = int(Decimal(value) * 1000000000)
    if result <= 0 or result > _MAX_INT64:
        raise VerificationError()
    return result


def _inspect(path: Path, size: int, expected_duration: int, limits: Limits,
             deadline: float, cancelled: Callable[[], bool]) -> tuple[int, int, int, int, str | None, str]:
    input_options = ['-max_alloc', '67108864', '-max_pixels', str(limits.max_pixels),
                     '-max_samples', '65536', '-protocol_whitelist', 'file,pipe',
                     '-f', 'mov', '-enable_drefs', '0', '-use_absolute_path', '0', '-threads', '1']
    entries = ('format=format_name,duration:stream=codec_type,codec_name,width,height,'
               'pix_fmt,avg_frame_rate,nb_frames,duration,channels,sample_rate')
    raw = _run(['/usr/bin/ffprobe', '-v', 'error', *input_options,
                '-show_entries', entries, '-of', 'json', str(path)], deadline, cancelled)
    data = json.loads(raw)
    streams = data['streams']
    videos = [s for s in streams if s['codec_type'] == 'video']
    audios = [s for s in streams if s['codec_type'] == 'audio']
    if len(videos) != 1 or len(audios) > 1 or len(streams) != len(videos) + len(audios):
        raise VerificationError()
    video = videos[0]
    width, height = video['width'], video['height']
    if (video['codec_name'] != 'h264' or video['pix_fmt'] != 'yuv420p'
            or type(width) is not int or type(height) is not int or min(width, height) < 1
            or width * height > limits.max_pixels):
        raise VerificationError()
    rate = video['avg_frame_rate']
    if not isinstance(rate, str) or not re.fullmatch(r'[0-9]{1,10}/[1-9][0-9]{0,9}', rate):
        raise VerificationError()
    if not 0 < Fraction(rate) <= limits.max_fps:
        raise VerificationError()
    duration = _duration(data['format']['duration'])
    video_duration = _duration(video['duration'])
    frames = _positive(video['nb_frames'])
    if (duration > limits.max_duration_ns
            or abs(duration - expected_duration) > limits.duration_tolerance_ns
            or abs(video_duration - duration) > limits.duration_tolerance_ns):
        raise VerificationError()
    for audio in audios:
        if (audio['codec_name'] != 'aac' or type(audio['channels']) is not int
                or not 1 <= audio['channels'] <= 2 or not 8000 <= _positive(audio['sample_rate']) <= 96000
                or _duration(audio['duration']) > duration + limits.duration_tolerance_ns):
            raise VerificationError()
        _positive(audio['nb_frames'])
    progress = _run(['/usr/bin/ffmpeg', '-nostdin', '-v', 'error', '-xerror',
                     '-err_detect', 'explode', *input_options, '-i', str(path),
                     '-map', '0:v:0', '-map', '0:a:0?', '-threads', '1',
                     '-fps_mode', 'passthrough', '-progress', 'pipe:1', '-nostats',
                     '-stats_period', str(limits.timeout_seconds + 1),
                     '-max_error_rate', '0', '-f', 'null', '-'], deadline, cancelled)
    report = dict(line.split('=', 1) for line in progress.decode('ascii').splitlines() if '=' in line)
    if (report.get('progress') != 'end' or int(report['frame']) != frames
            or abs(int(report['out_time_us']) * 1000 - duration) > limits.duration_tolerance_ns):
        raise VerificationError()
    # Re-read the exact private snapshot, never the caller's mutable source path.
    digest = hashlib.sha256()
    with path.open('rb') as verified:
        total = 0
        while chunk := verified.read(min(1024 * 1024, size - total + 1)):
            _check(deadline, cancelled)
            total += len(chunk)
            if total > size:
                raise VerificationError()
            digest.update(chunk)
    if total != size:
        raise VerificationError()
    return duration, frames, width, height, 'aac' if audios else None, digest.hexdigest()


@contextmanager
def verify_recording(source: Path, evidence: Evidence, limits: Limits,
                     *, cancelled: Callable[[], bool] = lambda: False) -> Iterator[VerifiedRecording]:
    """Yield a verified private snapshot; always remove it when the caller exits.

    The caller must eventually upload THIS snapshot and bind its whole-file digest,
    not reopen the source. Read-only mode is not an OS security/immutability boundary.
    """
    with tempfile.TemporaryDirectory(prefix='yhub-recording-') as directory:
        try:
            size, expected_duration = _validate(evidence, limits)
            deadline = time.monotonic() + limits.timeout_seconds
            path = Path(directory) / 'input.mp4'
            digest = _snapshot(source, path, size, evidence.prefix_sha256, deadline, cancelled)
            _container(path, size, deadline, cancelled)
            duration, frames, width, height, audio, after = _inspect(
                path, size, expected_duration, limits, deadline, cancelled)
            _check(deadline, cancelled)
            if digest != after:
                raise VerificationError()
            result = VerifiedRecording(evidence, path, digest, duration, frames, width, height, audio)
        except Exception:
            raise VerificationError('Recording media verification failed') from None
        yield result
