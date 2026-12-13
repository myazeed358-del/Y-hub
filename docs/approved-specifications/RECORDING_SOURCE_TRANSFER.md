# Conditional recording source transfer — 2026-12-13

Decision46 remains partial. This increment connects persisted job evidence to a private local source that the existing media verifier can consume. It does not upload, persist a full-media verification receipt, finalize a catalog entry or deploy a worker.

Previous verified remote: `ef03bb410385d2fd748a07fb92113335ddcb6ab4`, [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Main remains `36fa1f5fea3bc87ff6b5dd782e6d4844d46b0d26`. The existing provider/probe/observation/verifier changes are preserved without replay.

## Implemented contract

Migration `20261213094407_recording_output_evidence_reader.sql` adds a STABLE, service-only reader with an empty search_path and explicit revocation from PUBLIC/anon/authenticated. It joins the private observation to the current finished/complete job and requires matching job revision and provider identity. Missing/stale/ineligible observations yield null. Returned size/duration remain canonical decimal strings, with exact job/provider/object/ETag/prefix identity; no URL, credentials or file content is returned. Reads do not mutate jobs or add audit events. The existing private table privileges remain unchanged.

The opt-in `workers/recording/source.py` transfer accepts only a trusted configured HTTPS origin plus job id/revision, then obtains evidence from this RPC. It validates evidence and local size/duration policy before reading Storage. It checks private bucket status, HEAD metadata and If-Match, streams the exact UUID.mp4 object to a private temporary file, checks byte count and prefix SHA-256, and rechecks HEAD/privacy/persisted evidence before yielding the source. Every request stays on the configured origin. Normal TLS certificate verification applies; no environment proxy, redirect, signed URL or automatic retry is used.

Metadata mismatches, failed preconditions, non200 replies, duplicate headers/JSON keys, compression/range responses, truncated data and stale evidence reject the transfer. JSON is capped at16KiB; source bytes are bounded by trusted Limits. The credential is excluded from config repr and errors are generic. Temporary source files are0400 under0700 directories and are cleaned on success/failure/caller exceptions. The existing verifier consumes this source/evidence, then independently copies, fully decodes and hashes its private snapshot.

## Scope and limits

This is a trusted processing source transfer, not student playback/download delivery. The networked transfer and network-disabled decoder must be isolated separately in production. The local test composes their library contracts without claiming that deployment isolation is implemented. Source and verifier snapshots can coexist, requiring bounded scratch capacity for both copies.

Deadline/cancellation checks occur between I/O calls, with socket timeouts of at most one second capped by remaining time at request creation. A process watchdog is still required for OS DNS resolution or other stalls outside Python's socket timeout. The fixture proves local behavior, not the hosted Supabase gateway/Storage conditional-request semantics or production file sizes. No actual recording/provider/Storage request was made.

ETag/size/prefix matching is a historical source observation, not permanent immutability or a cryptographic proof of the entire original object. Final upload must use the exact verified snapshot and persist a full digest/immutable version under fresh authority. Reopening the mutable source or treating DownloadedRecording as ready would bypass the contract.

## Verification and migration status

Implementation `aee6321a7dc10607312e367edf72c19719767729`. All final checks exited0:

- 38 worker tests (16 new transfer cases,22 existing verifier/process cases), using a local HTTPS server/test CA and actual generated MP4 decoding. Includes a valid MP4 larger than the read buffer delivered in1KiB writes, with a matching final full-file digest. Tests cover scopes, limits, privacy before/after, stale evidence, ETag/size/MIME/encoding/framing mismatches, redirects, errors, truncation, prefix changes, TLS validation, deadlines, cancellation and cleanup. Log `/tmp/yhub-source-media-final.log`.
- 146 isolated PostgreSQL tests, including three new reader cases for exact int64 scope, stale/changed/missing jobs, browser-role denial and no read-side mutation. Log `/tmp/yhub-source-sql.log`.
- 14 native local GoTrue/PostgREST tests; the output-observation case now verifies the reader's service-only access, exact JSON contract and missing/stale null responses. Log `/tmp/yhub-source-http.log`.
- Complete main verification:2874 Vitest/295 files,36 Python, workspace TypeScript, architecture/math/module guards and production build. Log `/tmp/yhub-source-full.log`.
- Python source parsing and `git diff --check` passed. No disabled/skipped tests, no browser rerun and no actual hosted provider/Storage/media request.

Read-only ledger inspection of `rspdfdrmswixcmpozgzr` on2026-12-13 still returned73 entries. The nine recording aliases remain registered under external timestamps; do not replay them. Both `20261211145734_recording_output_observations` and the new `20261213094407_recording_output_evidence_reader` are unregistered and must be reviewed/applied in dependency order only with production authorization. No production SQL/migration/repair/deployment/cron action occurred. Local SQL uses PostgreSQL16; production was previously observed as17.11. No historical statement-hash recertification is claimed.

Current Supabase changelog and private-bucket/authenticated-download documentation were reviewed. No provider or SDK upgrade was required. The new object-versioning public alpha was not enabled or assumed available on this project.

Next: immutable stored binding of the exact verified snapshot and a persisted full-media verification receipt, authoritative semester dates, catalog finalization, scheduling/deployment and real provider/Storage/browser verification. Counts stay42 locally complete/29 partial/0 not started. Other decisions are not recertified by these focused changes. Account-wide Codex sessions remain unavailable. Prior PR50 headef03bb4 failed Vercel; inspect the newest published head before merge.
