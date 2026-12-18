Follow-up2026-12-13: [conditional source transfer](RECORDING_SOURCE_TRANSFER.md) now reads persisted evidence and supplies a checked private source to this verifier. Local HTTPS-to-decoder integration is tested. Immutable storage binding, final verification persistence and catalog readiness remain outstanding; the original verifier validation below is historical.

# Local recording media verification — 2026-12-13

Decision46 remains partial. This increment extends the previous prefix observation with full decoding of an actual local MP4. It is a standalone library under `workers/recording`, outside the app's math APIs, web bundle and Edge Functions. It is not deployed or connected to Storage, a queue or catalog finalization.

Base main: `36fa1f5fea3bc87ff6b5dd782e6d4844d46b0d26`. Previous verified remote: `21d5ffb9a11091c95c86cf333cd77a3079f3e749`, [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). The unfinished worker files from2026-12-11 were preserved and completed after the environment resumed on2026-12-13. No prior implementation was replayed.

## What the verifier proves

Trusted job/revision/provider/object evidence and explicit deployment limits are required. The source must be a regular local file, opened without following a final symlink or blocking on a substituted FIFO. Its exact size and prefix SHA-256 must match the observation. A private temporary copy is created and the source's metadata must remain unchanged during copying. The copy has a0700 parent directory and0400 permissions; it survives only inside the context manager.

The verifier checks the complete top-level MP4 envelope, requires moov/mdat and a supported ftyp, and rejects truncated/trailing data and unsupported layouts. FFprobe must identify one H.264/yuv420p video and optionally one mono/stereo AAC track. Dimensions, average frame rate, frame count and finite duration are checked against explicit limits/provider duration. FFmpeg decodes all selected audio/video to a null output with fatal decoding errors. Successful completion, decoded video frame count and output time must agree. Pixel ceilings are passed to the decoder too, alongside per-allocation and audio-frame sample caps.

Whole-file SHA-256 is computed before and after the decoder. The yielded result refers to the exact private snapshot and preserves its job/revision/evidence. Reopening the original source is not allowed for future binding: a caller must upload this verified snapshot while its context is open. Mutating the original after verification cannot change that snapshot. Mutating the snapshot during verification is rejected. Cleanup runs on success, decoder failure, cancellation and caller exceptions.

Subprocesses use no shell, inherit no service credentials, accept only file/pipe protocols with MOV demuxing and disabled external tracks, and have bounded stdout/stderr and a total deadline. Timeout/cancellation kills the process group. Decoder errors expose no diagnostics or paths. See the [worker contract](../../workers/recording/README.md) for deployment requirements and supported formats.

## Practical limits

This is full decoding of supported local media, not browser playback certification or confirmation of the recording's semantic content. Fragmented/encrypted/unrecognized layouts, extra tracks and other codecs fail conservatively. Test media are short generated fixtures, not a real LiveKit lecture or a production-size soak test. Source ETag remains historical metadata; a matching prefix and new whole-file hash do not prove permanent Storage immutability.

The subprocess wrapper is not an OS sandbox. Read-only file permissions do not protect against other code running as the same UID, and per-allocation limits are not a total memory quota. Actual deployment requires a patched, dedicated worker with network disabled and OS CPU/memory/disk/process limits. No runtime container, production worker or Edge Function was deployed. No dependencies were added to the web/math application.

## Verification

The dedicated suite passed22 tests using actual FFmpeg7.1.5/FFprobe and generated H.264/AAC/video-only/unsupported-codec fixtures. It covers successful decode/hash/cleanup, unsupported or extra streams, malformed metadata, size/scope/prefix/duration/resource bounds, corruption and truncation, symlinks/FIFOs, snapshot tampering, source replacement, generic errors, absent inherited credentials, bounded pipes and process termination on timeout/cancellation. Missing binaries fail the suite rather than skipping it. Log: `/tmp/yhub-media-focused-final.log`.

Implementation `0f0a21f8f282b56670f6cfaa9563c1ba12876ade`. The complete main verification suite exited0:2874 Vitest tests/295 files,36 Python tests, workspace TypeScript, architecture/math/module guards and production build. Log: `/tmp/yhub-media-full.log`. The final22 media tests also exited0 after decoder pixel/sample caps were added. `git diff --check` and Python source parsing passed. No disabled/skipped tests or unresolved local failures.

No schema/RPC/UI change was made in this increment, so SQL/native Auth/browser suites were not rerun. Their prior143 SQL/14 native Auth results are historical, not fresh media-pipeline evidence. The tests do not call LiveKit, Supabase Storage or production.

## Migration inventory and next step

Read-only Supabase inventory on2026-12-13 still contains73 registered migrations; the nine recording aliases in [the observation report](RECORDING_OUTPUT_OBSERVATIONS.md) remain registered under their production timestamps. `recording_output_observations` is still absent from the ledger. No new migration was added in this increment; no production SQL/migration/repair/deployment/cron change occurred. Schema definitions and historical statement hashes were not recertified in this read-only ledger check.

Next: conditionally fetch the persisted source into the worker, bind this exact verified snapshot to an immutable stored version/full digest, persist a verification receipt, supply authoritative semester dates and atomically finalize catalog access. Queue/scheduler integration and actual provider/Storage/browser verification remain. This library does not mark a recording ready.

Counts remain42 locally complete,29 partial,0 not started; no newly completed decision. The71-decision audit keeps the existing classifications and links this evidence for46. Account-wide Codex sessions remain unavailable. PR50's previous head21d5ffb failed Vercel; check the newest published head before any merge.
