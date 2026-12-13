# Offline recording media verifier

`verify.py` verifies a private local snapshot and yields it temporarily for a future trusted ingestion worker. It is a library, not a deployed service or public endpoint. It is deliberately outside the web app, math service and Supabase Edge Functions. It has no Python package dependencies beyond the standard library; Linux, Python3.10+ and patched `/usr/bin/ffmpeg` and `/usr/bin/ffprobe` are required. Tested with FFmpeg7.1.5 on Debian.

The caller supplies trusted `Evidence` from the service-only recording observation and explicit `Limits`. No client may select limits, source paths or evidence. Limits bound input bytes, duration, dimensions, frame rate, allowed duration discrepancy and the overall verification deadline. A source must be a regular file opened without following a final symlink. The copy rejects size/prefix mismatches and source metadata changes; it is private (directory0700, file0400). Verification and the returned whole-file SHA-256 concern this copy. The caller must consume this snapshot within the context manager; reopening the original source invalidates the binding.

Supported media is non-fragmented MP4 with a supported ftyp brand, exactly one H.264/yuv420p video track and optionally one mono/stereo AAC track. The top-level box envelope must be complete, including moov and mdat; metadata, frame count and duration must be consistent with the configured bounds and provider duration. FFmpeg then decodes all selected audio/video to the null muxer with fatal decoding errors. Completion, decoded video frame count and output time are checked. The snapshot is hashed before and after inspection; a changed file is rejected. Unsupported layouts/codecs fail conservatively. Passing the decoder is not cross-browser playback certification or proof that the lecture's semantic content is correct.

Subprocesses use argument lists, a minimal environment without inherited service secrets, MOV-only demuxing, disabled external track references and a file/pipe protocol allowlist. No shell or network URL is used. The pixel ceiling is also passed to the decoder, covering coded dimensions beyond the initial metadata; per-allocation and per-audio-frame sample caps are set. Both output pipes and total wall time are bounded; cancellation/timeouts kill the process group. Progress reporting is infrequent enough that successful long decodes do not fill the output budget. Decoder failures are generic and never return diagnostics or paths. The temporary directory is removed after success, failure or a caller exception.

This code is **not an OS sandbox**. Read-only permissions do not isolate other code with the same UID, and per-allocation limits are not a total memory budget. Deployment must run a patched, dedicated worker with network disabled, a private input/scratch filesystem, a nonprivileged UID and OS CPU/memory/disk/process limits. Use a job timeout large enough for the permitted media size/duration. Decoder binaries and limits are trusted deployment configuration. No such deployment is created by this increment.

Run actual generated-media and process-bound tests from the repository root:

```sh
bash scripts/test-recording-media.sh
```

The suite fails if required executables are missing; it does not skip media verification. Fixtures are generated locally at runtime and removed, not downloaded or committed. The main app regression suite remains `scripts/verify-architecture-refactor.sh`; run both for recording-worker changes.

Remaining integration: download the correct private object conditionally using trusted persisted evidence, upload this exact verified snapshot to an immutable version, persist its full digest and verification receipt, obtain authoritative semester dates, and atomically finalize authorized catalog access. There is no Storage/DB call, queue, upload, catalog-ready transition, scheduling or production rollout here. The returned evidence's ETag is still a historical source observation, not permanent Storage immutability.
