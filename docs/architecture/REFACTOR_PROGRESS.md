# Local verification receipt checkpoint — 2026-12-13

Implementation `79dfcc1` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Previous verified remote `403e14200bce3b4d8e6b93bf37989ea528296104`; main36fa1f5 unchanged. Read [RECORDING_VERIFICATION_RECEIPTS](../approved-specifications/RECORDING_VERIFICATION_RECEIPTS.md). Decision46 stays partial;42 locally complete/29 partial/0 not started unchanged.

New service-only receipt writer locks the job and output observation, compares exact current source evidence and stores the local decoder profile/full SHA-256/duration/frames/dimensions/audio with one atomic Owner-only audit. Identical submissions are idempotent; changed summaries or stale evidence conflict. Private forced-RLS table denies direct browser/service access. Reader only returns evidence matching current job/source, preserving bigint precision as strings. No job/catalog readiness mutation.

Opt-in receipt.py consumes a trusted VerifiedRecording inside its live context, rehashes the regular snapshot and checks size/prefix/full digest/metadata and policy before posting. No automatic retry; lost/invalid acknowledgement may follow a committed write, and an explicit identical retry is idempotent. Database structure checks are not cryptographic decoder attestation. Production still needs a networked controller separated from the isolated network-disabled decoder and a process watchdog.

PASS:49 worker tests (11 new),154 SQL (8 new),15 native Auth/PostgREST (1 new), full2874 Vitest/295 files,36 Python, types/guards/build. Initial SQL run found two null-parsing errors in the test helper; corrected and full SQL rerun passed. No skips/disabled tests or actual hosted provider/Storage/media call; no browser rerun. Local generated-media/TLS and native Auth tests do not prove immutable cloud storage or operational deployment.

Fresh read-only ledger73: prior nine recording aliases registered;20261211145734 observations,20261213094407 evidence reader and20261213201542 receipts unregistered, in dependency order. Do not replay aliases. Advisor baseline/remediation links are in the report. No production mutation/migration/repair/deployment/upload/cron; no historical hash recertification. Local PostgreSQL16 vs previously observed production17.11.

NEXT: upload/bind the exact verified snapshot to an immutable stored version/full digest under fresh authority; authoritative semester dates, catalog finalization, scheduling/deployment and real provider/Storage/browser verification. Previous published PR50 head403e142 failed Vercel; inspect newest published CI before merge. Account-wide Codex sessions unavailable. Historical checkpoints follow.

# Conditional source transfer checkpoint — 2026-12-13

Implementation `aee6321` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Previous verified remote `ef03bb410385d2fd748a07fb92113335ddcb6ab4`; main36fa1f5 unchanged. Read [RECORDING_SOURCE_TRANSFER](../approved-specifications/RECORDING_SOURCE_TRANSFER.md). Decision46 remains partial;42 locally complete/29 partial/0 not started unchanged.

New service-only STABLE recording_output_evidence RPC joins persisted observations to the current finished/complete job with matching revision/provider; returns precise decimal strings, no URL/content, null for stale/missing scope, no mutation. Opt-in source.py reads this evidence, checks private bucket and HEAD, streams a conditional If-Match download into a private source, verifies size/prefix, then rechecks HEAD/privacy/evidence. No supplied object URL, redirects, automatic retry or ready/catalog mutation. Actual local HTTPS source-to-decoder tests now exercise the contract, including a valid file larger than the read buffer.

PASS:38 worker tests (16 new transfer/22 verifier),146 SQL (three new reader cases),14 native Auth/PostgREST (expanded reader contract), full2874 Vitest/295 files,36 Python, types/guards/build. No skips/disabled tests or actual hosted provider/Storage/media call; no browser rerun. TLS fixture proves local behavior only. Transfer uses normal TLS and credential-free error messages; networked transfer must remain separate from the network-disabled decoder at deployment. Cooperative deadlines/per-I/O timeouts do not replace a process watchdog for OS DNS stalls. ETag/size/prefix are observations, not immutable whole-file identity.

Fresh read-only ledger73: nine prior recording aliases registered;20261211145734 observations and20261213094407 evidence reader unregistered. Do not replay aliases. No production SQL/migration/repair/deployment/cron; no historical hash recertification. Local PostgreSQL16 vs previously observed production17.11. New versioning alpha is not enabled or assumed available.

NEXT: immutable stored binding/upload of the exact verified snapshot and persisted full-media verification receipt under fresh authority; authoritative semester dates, catalog finalization, scheduling/deployment and actual provider/Storage/browser verification. Previous PR50 headef03bb4 failed Vercel; inspect newest CI before merge. Account-wide Codex sessions unavailable. Historical checkpoints follow.

# Full local media decode checkpoint — 2026-12-13

Implementation `0f0a21f` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Previous verified remote `21d5ffb9a11091c95c86cf333cd77a3079f3e749`; main36fa1f5 unchanged. Read [RECORDING_MEDIA_VERIFICATION](../approved-specifications/RECORDING_MEDIA_VERIFICATION.md). Preserved/completed the unfinished worker files from2026-12-11 after environment recovery. Decision46 remains partial; counts42 locally complete/29 partial/0 not started unchanged.

Standalone workers/recording verifier copies a regular source into a private temporary snapshot, checks scoped persisted evidence/size/prefix, validates top-level MP4 structure and H.264/AAC metadata, fully decodes supported tracks with FFmpeg, checks frame count/duration/completion and compares whole-file SHA-256 before/after. Caller must consume this snapshot inside the context; reopening the source breaks the binding. Generic failures, bounded output/deadline, cancellation/process-group termination, credential-free subprocess environment, no external tracks, decoder pixel/sample/allocation caps and unconditional cleanup. No web/math API or Edge Function imports, public endpoint, queue, Storage upload, catalog-ready state or deployment.

PASS: full verification2874 Vitest/295 files,36 Python, workspace types/guards/build;22 dedicated actual generated-media/process tests with FFmpeg/FFprobe7.1.5. Run both scripts/verify-architecture-refactor.sh and scripts/test-recording-media.sh for worker changes. No skips/disabled tests. Local generated MP4 proof is not actual LiveKit/Storage/browser or production-size verification. No SQL/native Auth/browser rerun for this no-schema/no-UI increment; earlier143 SQL/14 HTTP are historical.

Fresh read-only migration ledger remains73; prior nine recording aliases registered,20261211145734 observation migration not registered. No production writes, migration, repair, deployment or cron. No new schema or historical hash recertification. Library is not an OS sandbox: isolated patched worker with network disabled and total CPU/memory/disk/process limits remains a deployment prerequisite. File0400 is not permanent immutable Storage.

NEXT: conditional private source download, bind/upload the verified snapshot to an immutable stored version/full digest and persist verification, authoritative semester dates, then catalog finalization/scheduling and actual provider/Storage/browser verification. Previous PR50 head21d5ffb failed Vercel; inspect newest CI before merge. Account-wide Codex sessions unavailable. Historical checkpoints follow.

# Output observation persistence checkpoint — 2026-12-11

Implementation `8e633fa` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Previous verified remote `33bfbefa9a6b92c1726d0278632f74b4ba74a5fb`; main36fa1f5 unchanged. Read [RECORDING_OUTPUT_OBSERVATIONS](../approved-specifications/RECORDING_OUTPUT_OBSERVATIONS.md) and [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. New trusted observer checks finished/complete job, exact provider/room/object identity and sample evidence, then stores it under a locked revision check. Private RLS-forced table and service-only RPCs deny browser access. Identical evidence is idempotent with one atomic audit event; changed evidence conflicts. No job/catalog readiness transition or new HTTP/scheduler hook.

PASS: full verification2867 Vitest/295 files,36 Python, workspace types/guards/build; final43 focused observer cases and strict server types after full-string validation refinement (the full run contained36 observer cases, before seven added regressions);143 SQL including seven new cases;14 native Auth/PostgREST including one new case. No disabled tests or actual provider/Storage/media call; no browser rerun. Sample hash is not whole-file validation, and ETag is not permanent immutability.

Fresh read-only inventory now73 registered migrations: the prior nine recording migrations were applied externally with alternate timestamps. The report maps aliases; DO NOT replay them. Expected job columns/forced RLS and helper definitions exist on production17.11. New20261211145734 observations migration/table remains absent. No production mutations/migrations/repair/deployment/cron. Local PostgreSQL16 differs from production17.11; no full historical statement-hash certification. Production advisor baseline findings are documented with remediation links, not changed or declared clean.

NEXT: immutable media binding and full media verification, authoritative semester dates, then ingestion/catalog finalization and observer scheduling/operational deployment with real provider/Storage checks. Counts42 locally complete/29 partial/0 not started unchanged; no newly completed decision. Previous PR50 head33bfbef failed Vercel; inspect newest CI before merging. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Private storage probe checkpoint — 2026-12-11

Implementation `0f154f8` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Previous verified remote `7f30c7fcdc3b4456fd8902d8fcbb3986afeb2a9e`; main36fa1f5 unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. Injected storage probe checks private bucket, exact provider size, MIME/encoding and strong ETag; reads <=4KiB conditionally with If-Match and strict Content-Range/length; validates bounded ftyp/MP4 brands; rechecks HEAD and private bucket. Output is scoped size/ETag/prefix SHA-256 only. Redirects refused; requests support deadline/cancellation; errors are generic.

This is sampled storage evidence only: prefix hash is not a whole-file checksum; ETag stability is not permanent immutability or cryptographic identity. No complete container, codec, duration or playback verification. Unsupported initial MP4 box layouts fail conservatively. Module is not wired to catalog readiness. Next: immutable media binding/full content verification, authoritative semester, evidence persistence/ingestion/catalog finalization and real provider/Storage verification plus operational cron/deployment.

PASS: complete verification2831 Vitest/294 files,36 Python, workspace types/guards/build;17 new focused probe cases; strict server types. Saved full log confirms completion after tool-wait interruption. No disabled tests, SQL/native Auth/browser rerun or real storage/media call. Last inventory2026-12-10 remains64 registered/nine local recording migrations absent, not recertified. No production SQL/deployment/cron changes. Counts42 locally complete/29 partial/0 not started unchanged. Previous PR50 head7f30c7f failed Vercel; inspect newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Completed-output evidence checkpoint — 2026-12-11

Implementation `97254af` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Previous verified remote `97254af67cd2c1c437d91a9fd524d0013fc6de96` (implementation before this report); prior branch ended atba0cfe8. PR49 was merged externally into main36fa1f5; its tree exactly matched the prior base, so the existing checkout was switched to a new branch without replaying old work or creating a worktree. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md).

Decision46 remains partial. Read-only completedOutput validates exact Egress/room/original job path, explicit MP4, configured private destination, single result filename and canonical positive int64 size/duration. Returned decimals retain precision; URL fields are never followed or exposed. This is provider evidence only, not storage verification or readiness. No catalog state is changed. Command handler depends only on start/stop provider methods, keeping the new evidence method outside its command contract.

PASS: complete architecture verification2814 Vitest/293 files,36 Python, types/guards/build;51 focused provider cases (26 new); strict server types. The tool connection interrupted while waiting, but the saved full log confirms completion; no repeated mutation was needed. No disabled tests, SQL/native Auth/browser rerun or real provider/media call. Schema shape checked against installed @livekit/protocol1.52.1. Last read-only inventory2026-12-10 remains64 registered/nine local migrations absent, not recertified. No production SQL/deployment/cron changes.

Next: trusted storage/content/immutability verification, authoritative semester end, evidence persistence/ingest and catalog finalization, then operational provider/cron verification. Counts42 locally complete/29 partial/0 not started unchanged. Check PR50 latest CI before merge; previous PR49 preview failures are historical and do not establish PR50 status. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# One-shot closure stop checkpoint — 2026-12-10

Implementation `d5c1b70` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `27cef785e75633bbacf4ca2e78509bf45ad5b2f6`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. After fresh provider observation, scheduled lifecycle reconciler can claim one audited stop for closed/cancelled/expired/deleted lectures with known starting/active provider identity. Revision and one-time marker prevent duplicate automatic claims; ending/unknown/terminal jobs do not dispatch. Token completion reuses existing acknowledgement fencing. Lost claim/provider/ack outcomes never automatically repeat stop; manual current-manager intervention may be required after reconciliation.

Scheduler now may issue guarded StopEgress, not only read provider history. Lease expiry cannot reset closure_stop_claimed. Closure detection is polling-based and needs deployed cron; no immediate/event-driven stop guarantee. Existing host-grace closure is honored once committed. Queued-start sweep is not added. A terminal command still does not prove playable media.

PASS: complete verification2788 Vitest/293 files,36 Python, types/guards/build; strict server types;136 SQL (5 new);13 native Auth/PostgREST (1 new);4 new lifecycle scenarios. No disabled tests, browser rerun or real provider/media call. Fresh read-only inventory64 registered/nine local recording migrations absent including20261210185254. No production SQL/deployment/repair or alias replay. Local PostgreSQL16 differs from production17.11; no statement-hash recertification. Next: source/calendar/catalog completion, playable processing and real provider verification plus cron/deployment. Counts42 locally complete/29 partial/0 not started unchanged. Previous head27cef78 failed Vercel; inspect newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Opt-in recording controls checkpoint — 2026-12-10

Implementation `a6065f6` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `bd9ce91c39edf46a3fee4b5910ef9bbd5acfb3fe`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. VITE_RECORDING_COMMANDS_ENABLED defaults off; connected current moderators get start/stop/refresh controls. Caller repository validates scope/state/revision and strips extra fields. Initial/current server state gates mutations, unresolved requests block new starts, stop uses revision, and errors require refresh. Failed starts reuse their pending UUID within the mounted view; no browser persistence or automatic mutation retry. Remount rechecks latest server job. Late previous-lecture results are ignored; disconnect/demotion hides controls. Provider notice remains independent; accepted requests do not imply ready files.

PASS: complete verification2784 Vitest/293 files,36 Python, types/guards/build;10 new tests across controls/repository/room integration.2 Chromium scenarios with synthetic Auth/data/media verify390px Arabic and1280px English start/stop/disconnect/no overflow; Arabic screenshot inspected. No real provider/S3 call or actual recording. No SQL/native Auth rerun for this UI-only change. Last earlier2026-12-10 inventory64 registered/eight local recording migrations absent, not recertified.

Next: cron registration/deployment, stop-on-closure, source/calendar/catalog completion and real provider/media verification. Flags/endpoints remain disabled by default; no production changes. Counts42 locally complete/29 partial/0 not started unchanged. Previous headbd9ce91 failed Vercel; inspect newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Authenticated reconciliation trigger checkpoint — 2026-12-10

Implementation `689a919` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `c85bfea4b17e2409e4f1c68229763a129733b0cf`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. New recording-reconcile empty-POST entry point requires exact service bearer and dedicated secret, rejects Origins/bodies/client job selection, keeps platform JWT verification and defaults disabled. It wires real scheduled coordinator/provider through45-second abort-aware transport with64KiB RPC response bounds and redirect refusal. Abort prevents later RPC/provider calls/checkpointing, not already accepted remote writes. Replies expose counters only; failed pages save backoff and return503.

Next: actual cron registration/deployment and operational provider verification, then browser controls, stop-on-closure, source/calendar/catalog completion and real media. No cron, secrets configuration or production mutation occurred. Trigger tests use injected HTTP responses; no deployed gateway or real provider proof. Runtime fetch must honor AbortSignal; cancellation is not process termination.

PASS: complete verification2774 Vitest/291 files,36 Python, workspace types/guards/build;11 new scheduler HTTP cases; strict server types. No disabled tests. No SQL/native Auth/browser rerun in this no-schema-change batch; previous131 SQL/12 native cases are historical. Last inventory earlier2026-12-10:64 registered/eight local migrations absent; not recertified. Counts42 locally complete/29 partial/0 not started unchanged. Previous headc85bfea failed Vercel; inspect newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Durable scheduler checkpoint — 2026-12-10

Implementation `b28f1a0` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `6a30054a9e872a22fe35ff574a64827cfe8af168`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. Private singleton stores cursor/pending cursor, lease token/deadline and due time. Service claim freezes up to5 candidates for5 minutes; matching unexpired completion saves the server-derived cursor and applies1s next-page/30s next-pass/60s failed-page delay. Concurrent valid leases are excluded; expired workers may overlap read-only observations, with per-job revisions and scheduler tokens fencing stale writes. This never reclaims start/stop command dispatch.

Next: authenticated scheduler HTTP trigger/cron registration and runtime cancellation, then controls, stop-on-closure, source/calendar/catalog completion and real provider/media verification. Injected worker only, no operational deployment. Cursor leases can safely replay provider reads; no exactly-once provider execution claim.

PASS: complete verification2763 Vitest/290 files,36 Python, types/guards/build; strict server types;131 SQL (5 new);12 native local Auth/PostgREST (1 new). Coordinator21 cases include5 new scheduler cases. No disabled tests, browser rerun or real recording. Fresh read-only inventory64 registered/eight local recording migrations absent including20261210144307. No production SQL/deployment/repair or alias replay. Local PostgreSQL16 differs from production17.11; no statement-hash recertification. Counts42 locally complete/29 partial/0 not started unchanged. Prior head6a30054 failed Vercel; inspect newest head before merging. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Bounded reconciliation worker checkpoint — 2026-12-09

Implementation `cf8cfb9` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `bbf253249a0a3cd893d748017db3f243e63886a0`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. Service-only read-only candidate scan uses UUID keyset pagination and at most5 jobs. Injected worker validates the full page before sequential reconciliation, continues after individual errors without retry, and returns sanitized counts/continuation. processed is not proof of completed media. Scheduler must persist cursor and reset to null after each pass; failed jobs and insertions behind the cursor are revisited next pass.

Next: authenticated scheduler transport, persistent cursor, cadence/backoff and runtime budget, then browser controls, stop-on-closure and source/calendar/catalog completion plus real provider/media verification. No actual scheduler or deployment exists. Concurrent worker scans can overlap; revision fencing protects persistence. No start/stop replay, lease or timeout-based release.

PASS: complete architecture verification2758 Vitest/290 files,36 Python, types/guards/build; strict coordinator/batch types;126 SQL (3 new);11 native Auth/PostgREST (1 new). New9 batch tests plus1 wiring test. No disabled tests, browser rerun or real provider/S3 recording. Fresh read-only inventory64 registered/seven local recording migrations absent including20261209114303. No production SQL/deployment/repair or registered alias replay. Local PostgreSQL16 differs from production17.11; no statement-hash recertification. Counts42 locally complete/29 partial/0 not started unchanged. Previous headbbf2532 failed Vercel; inspect newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Recording command HTTP checkpoint — 2026-12-09

Implementation `f9f1d20` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `a415bdab315144f945428eb06d4c4238b010ed4a`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. New recording-command Edge entry point is opt-in with platform JWT verification, Auth lookup, strict bounded start/stop bodies, caller-JWT reservation and service dispatch. No public reconciliation or client provider IDs. Responses are no-store allowlisted receipts; provider acknowledgement loss does not retry mutation. Configuration references are documented; no environment values or deployment changed.

Next: operational reconciliation scheduling, browser controls, stop-on-closure, source/calendar/catalog completion and real provider/media verification. Do not enable before these rollout dependencies are reviewed. HTTP tests inject Auth/PostgREST/provider upstreams; they do not certify deployed interoperability or playable recording.

PASS: complete architecture verification2748 Vitest/289 files,36 Python, workspace types/guards/build;9 new handler cases; strict server handler types. No disabled tests. No SQL/Auth-native/browser rerun because this batch has no schema changes; prior batch123 SQL/10 native tests remains historical evidence. Last inventory earlier2026-12-09:64 registered/six local migrations absent; not recertified. No production SQL/deployment or real recording. Counts42 locally complete/29 partial/0 not started unchanged. Previous heada415bda failed Vercel; inspect newest head before merging. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Durable provider reconciliation checkpoint — 2026-12-09

Implementation `d840724` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `78bdf08c6d7cc41eb30576045aa4e4660acd4893`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. Service-only snapshot and revision-fenced reconciliation persist exact provider observations, preserve known identity, invalidate stale dispatch receipts and audit atomically. Missing history leaves jobs unchanged; browser roles cannot submit observations. Provider discovery/status and persistence are wired through an injected worker, not a deployed endpoint.

Next: operational scheduling, HTTP/controls, stop-on-closure, source/calendar/catalog completion and real provider/media verification. Revision fencing covers local writes, not upstream observation freshness. A terminal job is not proof of playable media. No production changes or deployment. Fresh read-only inventory64 registered; six local recording migrations absent including new20261209102031. Never replay registered aliases. Local PostgreSQL16 differs from production17.11; no statement-hash recertification. Other account-wide Codex sessions remain unavailable.

PASS: complete architecture script2739 Vitest/288 files,36 Python, workspace types/guards/build; strict server types;123 isolated SQL (7 new);10 native local Auth/PostgREST cases (1 new). Coordinator15 cases include7 new reconciliation tests. No disabled tests, browser rerun or actual LiveKit/S3 recording. Counts42 locally complete/29 partial/0 not started unchanged. Previous head78bdf08 failed Vercel; inspect newest head before merging. Historical checkpoints follow.

# Provider output discovery checkpoint — 2026-12-08

Implementation `f26fe35` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `2062aa95b1d78098a363a0b31436320b398c70f0`; main8ccd41f unchanged. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial. Read-only ListEgress discovery matches one exact reserved output, room, private bucket and configured endpoint, rejects duplicate/conflicting evidence and returns an allowlisted receipt. Missing/unsupported history never authorizes retry or releases a reservation. Protocol field shape checked against installed1.52.1 definitions, not a live provider.

Next: durable reconciliation RPC with revision fencing and trusted observations, then scheduling, HTTP/controls and source/calendar/catalog completion. Discovery alone does not change job state or establish playable media. No SQL changes, production calls/deployment or real provider/S3 recording. Last migration inventory2026-12-07 remains64 registered/five local absent; no fresh certification. Counts42 locally complete/29 partial/0 not started unchanged.

Verification:2732 Vitest/288 files, workspace types/guards/build passed;25 focused provider cases (10 new) and strict server types passed. Full script reached Python but TestClient stalled under network isolation; its process was stopped and all36 Python cases passed separately with the sandbox restriction lifted. Do not claim an uninterrupted full-script pass. No disabled tests, browser/SQL rerun or real provider proof. Previous head2062aa9 failed Vercel; inspect newest head before merge. Other account-wide Codex sessions remain unavailable. Historical checkpoints follow.

# Durable recording command checkpoint — 2026-12-07

Implementation `476a37b` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `58cc2ea62f9278de97c39e32ec65e90559739134`; main8ccd41f. Read [RECORDING_COMMANDS](../approved-specifications/RECORDING_COMMANDS.md). Decision46 remains partial: authenticated current-manager reservations, one unresolved job per lecture, one-time service dispatch, wall-clock and assignment recheck, revision/token fencing, atomic audit and injected provider coordinator. Queued starts can be cancelled; known recordings may be stopped after closure. Unknown results remain reserved without timeout retry.

Next: trusted ambiguous-outcome reconciliation against reserved output, then HTTP binding/controls and actual source/calendar/catalog completion. No deployed recording endpoint, real provider/S3 recording or user controls yet. Authorization ends at dispatch transaction; later changes still need reconciliation. Do not equate provider acknowledgement with a playable recording.

PASS: complete verification2722 Vitest/288 files,36 Python, workspace types/guards/build;23 focused provider/coordinator cases plus strict server types;116 university SQL (13 new);9 native local Auth/PostgREST cases (2 new). Initial SQL migration syntax and test NULL-decoding errors were corrected, then the entire SQL/HTTP sequence passed. No disabled tests. No browser rerun or real video/provider call. Local PostgreSQL16 differs from production17.11.

Fresh read-only Supabase inventory64 registered; five local recording migrations absent, including new20261207143201. Do not replay aliases; no production SQL/deployment/repair or statement-hash certification. Counts42 locally complete/29 partial/0 not started; all29 partial decisions still need work. Prior PR head58cc2ea failed Vercel; check newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Recording transport and participant notice — 2026-12-05

Implementation `b22dead` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `c7bae845f39dd0ee4b25164bac7781b3c88d5932`; main8ccd41f. Read [RECORDING_PROVIDER](../approved-specifications/RECORDING_PROVIDER.md).46 is now partial: all-participant notice driven by server SDK recording state and a server-only Egress start/status/stop transport. No HTTP entry point or user-facing start/stop controls; the adapter alone does not authorize, audit or deduplicate operations. Ambiguous mutation results must be reconciled before retry. Stop does not require upload credentials. Provider protocol compatibility still needs real verification.

Next priority: durable current-manager authorization/audit/reservation and reconciliation around the adapter, then controls and actual video/source/catalog completion. Do not expose the raw adapter directly to browsers or imply that users can record already. Counts42 locally complete/29 partial/0 not started; zero not started is NOT completion of29 partial decisions.

PASS: complete verification2714 Vitest/287 files (18 new),36 Python, all workspace types/guards/build; final15 adapter cases and separate strict server types;2 Chromium notice scenarios with synthetic media and Arabic screenshot inspection. No disabled tests, no real provider/S3 call. SQL/native HTTP suites not rerun; no schema/RLS/auth changes. Last inventory earlier2026-12-05:64 registered and four recording migrations absent; no new certification, production writes/deployment/repair. Previous PR headc7bae84 failed Vercel; check newest head before merge. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Private recording range gateway checkpoint — 2026-12-05

Implementation `cc6dd08` on feature/recording-catalog-20261201 / [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `0cd2d9a98d4d8a44f938876a8926c80a3aa5d3e4`; main8ccd41f. Read [RECORDING_DELIVERY](../approved-specifications/RECORDING_DELIVERY.md).64 advances to partial: identity-bound30-second tickets, Auth plus current DB gate at issuance/every <=1MiB range and after storage I/O, separate download scope, strict media response validation, no public storage URLs. Disabled by default. No player/assembler/actual video ingest or operational verification;46 remains missing.

New20261205112853 migration provisions private lecture-recordings bucket and restrictive ALL storage.objects policy for anon/authenticated, preventing direct bypass despite permissive grants while preserving other buckets/service access. Public existing bucket causes reviewable migration failure instead of changing existing data. No objects uploaded or production changes. Gateway follows installed storage-js2.117.1 /object/<bucket>/<key> transport; future trusted ingest must supply immutable UUID.mp4 objects.

PASS: complete verification2696 Vitest/286 files,36 Python, types/guards/build; final24 gateway cases and separate strict Edge-handler types;103 university SQL including5 new restrictive-policy cases. No disabled tests. Storage/Auth upstreams are synthetic in gateway tests; SQL uses platform table stand-ins and PostgreSQL16. No real media/Storage claim or browser rerun. No disk exhaustion this batch.

Counts42 locally complete/28 partial/1 missing (46). Fresh read-only Supabase inventory64; catalog/trash/retries/private-storage migrations absent. Never replay registered aliases. No production SQL/deployment/repair. PR49 previous0cd2d9a failed Vercel; inspect latest head before merging. Passing-work merge is user-authorized; production changes require separate explicit approval. Other account-wide Codex sessions unavailable. Historical checkpoints below.

# Recording retry coordination checkpoint — 2026-12-04

Implementation `7e113a4`, branch feature/recording-catalog-20261201 and [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `495ec4218622794228f6240b8c50bcda73720bc3`; main8ccd41f. Read [RECORDING_RETRIES](../approved-specifications/RECORDING_RETRIES.md). Decision61 advances to partial with trusted-source recoverability assertion, service-only due claims, three attempts,1/5/15-minute backoff,10-minute leases, revision/token fencing, abandonment exhaustion and honest UI states. No actual video processor, scheduler, source verification adapter or manual intervention workflow is implemented. External processor idempotency remains required.

Validation:2672 distinct Vitest tests/285 files (2599 broad +73 after8 ENOSPC loading failures),36 Python, all types/guards/generated artifact and build passed. The complete script failed on disk exhaustion, so do not claim an uninterrupted full-suite pass.98 university SQL (9 new), then31 final recording SQL cases after nullable status fix;7 final real Auth/PostgREST cases (1 new);3 Chromium scenarios with queued/exhausted manager UI. All final checks passed; no disabled tests. Only this batch's disposable volumes were cleaned. The university fixture now removes its own anonymous volume on exit, preventing future leaks; old volumes and project files preserved.

Counts42 locally complete/27 partial/2 missing;46/64 missing. Fresh read-only Supabase inventory64; catalog/trash/retry migrations all absent. Do not replay registered aliases. No production writes/deployment/repair. PR49 previous495ec42 failed Vercel; check new head before merging. User authorizes merging passing work, not production SQL. Other account-wide Codex sessions unavailable. Historical checkpoints below.

# Recording trash checkpoint — 2026-12-03

Implementation `47ff5d4`, same branch feature/recording-catalog-20261201 and [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `870b7b9a75ba5e4625314fd8ecaf537935e5345c`; main remains8ccd41f. Read [RECORDING_TRASH](../approved-specifications/RECORDING_TRASH.md). Decision60 advances to partial: logical deletion blocks every role, restoration before min(deleted+168h,original expiry), current-manager locks/CAS/atomic audit, private restore and Arabic/English controls. No physical media purge or real recording/delivery claim.

PASS: complete verification,2671 Vitest/285 files (4 new),36 Python, guards/types/build;89 isolated university SQL (7 new),6 real local Auth/PostgREST (2 new),3 Chromium scenarios including manager trash/restore and student controls. Arabic screenshot inspected. No disabled tests. Counts42 locally complete/26 partial/3 missing; missing46/61/64. List every decision group in delivery.

Fresh read-only Supabase inventory still64 registered; catalog20261201113006 and trash20261203183258 both absent. Do not replay earlier aliases. No production writes/deployments/repairs. PR49 previous head870b7b9 failed Vercel; public status points to authenticated logs without an actual cause. Check the new head before any merge; passing-work merge is user-authorized, production changes are not. Other account-wide Codex sessions unavailable. Historical checkpoints follow.

# Recording catalog checkpoint — 2026-12-01

Implementation `f3cc77d`; branch `feature/recording-catalog-20261201`, based on main `8ccd41f`. Previous verified remote `aaf7d40`; PR48 externally merged with identical file tree. Read [RECORDING_CATALOG](../approved-specifications/RECORDING_CATALOG.md) for implementation, tests, limits and migration aliases. Published as [PR49](https://github.com/myazeed358-del/Y-hub/pull/49). Previous verified remote `1c0a8ffa980981072d54964385c4f0c60e1c7bc9`; Vercel pending at publication. Do not update merged PR48 for this work.

PASS:2667 Vitest/285 files,36 Python, complete architecture verification/build/types; final47 online-lecture cases and types;82 university SQL (15 new),4 new native Auth/PostgREST,3 Chromium scenarios. Counts42 complete locally/25 partial/4 missing;48/49/53 now partial,46/60/61/64 still missing. No real media recording/playback/download claim.

Fresh read-only Supabase inventory:64 registered; all10 formerly pending migrations externally applied under new timestamps. Do not replay by local version mismatch. Only new20261201113006 catalog remains absent by logical name. No fresh byte-equivalence certification, production write/deploy/repair. Production approval remains separate. Account-wide Codex sessions unavailable. Publication and merging passing changes authorized by user; inspect new PR/head checks before merging. Earlier checkpoints below are historical.

# Durable host grace and closure checkpoint — 2026-11-30

Current branch integration/approved-work-20261123, PR48. Previous verified remote **9acdf58**; implementation **d97ecae**. Read [LIVE_HOST_GRACE](../approved-specifications/LIVE_HOST_GRACE.md). Decision58 moves from missing to partial: current-manager explicit termination, durable closure+atomic immutable audit, fresh admission denial, provider DeleteRoom retry, persisted observed five-minute host absence and revision tickets preventing stale/replayed observations. A100-room oldest-first watch batch allocated before ListRooms also tracks disappeared provider rooms. Failed provider reads never count as absence. The currently observed authorized host/admin can reset grace before closure. Recording stop remains absent.

UI confirms irreversible termination, validates success, explains pending disconnection and handles both late navigation acknowledgements and provider-disconnect-before-success. Closure acknowledgement is scoped to the lecture view rather than connection generation; device/chat actions retain their stricter connection-generation guards. No enrollment, schedule or attendance history is deleted.

PASS: broad2651 Vitest/282 files plus final61 focused cases including5 later cases (2656 distinct;16 new),36 Python,8 module guard cases, workspace types, architecture/math/module guards, generated artifact and Vite build. Final app types rerun after the acknowledgement fix. Final67 university SQL cases (8 new) and5 native Auth/PostgREST cases (2 new) passed against final migration. No disabled tests. Other audit/academic SQL and browser media scenarios were not rerun. Provider/SDK tests are mocked; no real media/recording deployment claim.

58 remains partial for authenticated provider disconnect/return events and strict timing, actual scheduler/provider verification, recording stop/finalization and already-issued token teardown. Timer starts on observed absence; current authorized presence at a later evaluation resets it even after a prior wall-clock deadline. Missed polls/brief host presence and provider outage affect evaluation. Existing30-second provider tokens cannot be recalled by this SQL. Operational scheduling is not enabled. Deploy reviewed SQL before updated Edge code only after explicit production approval.

Production migration list refresh timed out twice. Last successful inventory2026-11-29:54 registered through logical0056 and9 pending; new20261130094041 makes10 local pending relative to that snapshot, not a fresh live inventory certification. No production SQL/write/deployment, repair/reapplication or statement-hash recheck. Local PostgreSQL16 versus production17.11 remains a limit.

Counts42 locally complete/22 partial/7 missing. Remaining missing46,48,49,53,60,61,64 all depend on recording infrastructure. List all decision groups each delivery. PR46/47 already merged, main verified2073ff7. Publication/merging passing work is authorized; PR48 stays draft pending unresolved Vercel preview, so check latest head/status. Other account-wide Codex sessions are unavailable. Prior checkpoints below are historical.

# Live authority propagation checkpoint — 2026-11-29

Current branch integration/approved-work-20261123, PR48. Previous verified remote **424ef5d**; implementation **d311c04**. Read [LIVE_AUTHORITY_TRANSFER](../approved-specifications/LIVE_AUTHORITY_TRANSFER.md). Decision67 moves from missing to partial: service-only current admission/moderator receipt, validated reconciler updates through room-scoped UpdateParticipant, removal of former ineligible instructors, unchanged-room/media behavior, and live local metadata updates to moderator UI. Existing current-DB moderation guards remain authoritative. Missing local identity fails closed. Join tokens never grant roomAdmin or client metadata editing. The installed SDK's Room implementation was checked for local metadata event forwarding.

PASS:2640 Vitest/282 files,36 Python,8 module guard tests, all workspace types, architecture/math/module guards, generated artifact and Vite build. Complete suite passed.45 focused lecture/Edge cases (7 new);59 isolated university SQL cases (1 new);3 new native local Auth/PostgREST cases. Final app types rerun. No disabled tests. Other audit/academic SQL and browser media scenarios were not rerun; provider HTTP/SDK are mocked, not a real media deployment.

Fresh read-only Supabase inventory:54 registered through logical0056;9 local migrations pending including20261129140759. No production SQL/write/deployment, repair, registered migration replay or statement-hash recheck. Local PostgreSQL16 differs from production17.11. Deploy reviewed RPC before updated Edge handler; real reconciliation scheduling and provider verification are outstanding. Course/role changes already have transactional audit evidence; reconciliation does not duplicate per-poll events.

Counts42 locally complete/21 partial/8 missing.67 still needs operational immediate propagation, real provider proof, five-minute host absence handling and recording continuity. Cross-provider updates and DB snapshots are not atomic; display metadata can briefly lag concurrent changes while moderation RPCs check current authorization. Remaining missing decisions:46,48,49,53,58,60,61,64. List all decision groups each delivery. PR46/47 already merged; main verified2073ff7. Publish/merge passing work is authorized, but PR48 remains draft while Vercel preview is unresolved; inspect latest head/status before merging. Other account-wide Codex sessions are unavailable. Historical checkpoints follow.

# Audited page export checkpoint — 2026-11-28

Current branch integration/approved-work-20261123, PR48. Previous verified remote **0f35f12**; implementation **f120694**. Read [AUDIT_PAGE_EXPORT](../approved-specifications/AUDIT_PAGE_EXPORT.md). Decision69 advances with bounded Owner JSON export of1–25 selected page events. The server checks current DB role under lock, fetches authoritative redacted rows/people, rejects duplicates/missing IDs, and commits immutable issuance evidence before returning data. Export ID equals evidence ID; issuance is not proof of file storage. Existing reader scopes and append-only protections remain unchanged. No purge or production changes.

Client validates response membership/format, cancels late downloads on page/loading/identity changes, suppresses double clicks, cleans object URLs and distinguishes issuance from completed download. Error messages acknowledge ambiguous committed issuance. Arabic/English filters and controls included.

PASS:2633 Vitest/282 files,36 Python,8 module guard tests, all workspace types, architecture/math/module guards, generated artifact and Vite build. Complete verification script passed in one run with local runtime permission.56 audit UI/repository cases (13 new);53 isolated SQL cases (5 new);8 native local Auth/JWT/PostgREST cases (1 new), including same-token demotion and missing-ID409;3 Chromium scenarios (Arabic390 Admin/Owner, English1280 Owner) with real JSON file read-back for Owners over synthetic network. No disabled tests. Other academic/university SQL and unrelated HTTP suites were not rerun.

Fresh read-only migration inventory confirms54 registered through logical0056;8 pending local migrations including20261128161149. No reapplication/repair, production write/deployment/deletion or statement-hash recheck. Local PostgreSQL16 vs production17.11 remains a limit.

Counts42 locally complete/20 partial/9 missing.69 still needs protected expiry/scheduling, scoped Admin/Doctor/Student visibility and rollout. List all decision numbers per delivery. PR46/47 merged; main verified2073ff7. Publication/merging passing changes is authorized; PR48 remains draft pending its unresolved Vercel preview, so inspect the latest head/status before any merge. Other account-wide Codex sessions are unavailable. Prior checkpoints below are historical.

# Audit retention controls checkpoint — 2026-11-28

Current branch integration/approved-work-20261123, PR48. Previous verified remote **c6f41b2**; implementation **31f2712**. Read [AUDIT_RETENTION_CONTROLS](../approved-specifications/AUDIT_RETENTION_CONTROLS.md). Decision69 advances from missing to partial: Owner-only24-month default/12–60-month configuration, per-event investigation holds/releases, optimistic revision checks, atomic immutable audit evidence and localized controls. No deletion privilege, purge job or change to existing read scopes. Future maintenance must take the policy lock and exclude active holds; released hold FK rows still restrict deletion until explicitly handled. Remaining: expiry processing/scheduler, audited export, scoped Admin/Doctor/Student visibility and rollout.

PASS:2620 Vitest/280 files,36 Python,8 module guard tests, workspace types, architecture/math/module guards, generated artifact and Vite build; final43 audit UI/repository cases;48 isolated SQL cases including9 new;7 real local Auth/JWT/PostgREST cases including2 new;3 Chromium Arabic390 Admin/Owner and English1280 Owner scenarios. Final app types rerun. The sandboxed full script hung at FastAPI TestClient after successful build; stopped only that test process and reran all36 Python tests with local runtime permission, PASS. No disabled tests. Initial SQLSTATE40001 caused PostgREST retries; fixed to PT409 and reran final SQL/HTTP suites successfully. Initial browser run found no preview server; started localhost5175 and final3 scenarios passed. Browser network fixtures do not prove production readiness.

Fresh read-only Supabase migration inventory confirms54 registered through logical0056;7 local migrations pending including20261128032953. No registered migration reapplied, no production write/deployment/deletion. Historical statement hashes were not rechecked. Local fixtures PostgreSQL16; production17.11 not tested.

Counts **42 locally complete,20 partial,9 missing**; list all decision numbers every delivery. PR46/47 already merged, main last verified2073ff7. Push/merge passing work remains authorized, but PR48 remains draft while its Vercel preview failure is unresolved; check the latest published head/status before proceeding. Other account-wide Codex sessions remain inaccessible. Earlier checkpoints below are historical.

# Written syntax feedback checkpoint

Current branch integration/approved-work-20261123, PR48; previous verified remotea5a7bb8. Implementation **ca82ad2** advances29 with parser-backed advisory written syntax feedback. Read [PRACTICE_SYNTAX_FEEDBACK](../approved-specifications/PRACTICE_SYNTAX_FEEDBACK.md). Uses the existing public parseWrittenPolynomial for x/t with/without integration constant; no alternative grammar, hidden question/key/score data, eval, normalization of the user's stored text or save blocking. Syntax support does not establish correct variable/answer form or correctness for a particular question. Server grading/review remains authoritative.

PASS:2606 Vitest/278files,36 Python,8 guard cases, workspace types, architecture/math/module checks, generated artifact and Vite build.67 focused cases including26 new;4 final Chromium Arabic/English390/1280 scenarios assert supported/review feedback then preserve/save/recover the same text. Arabic mobile screenshot reviewed. Existing Vite5175 served the current checkout; attempted duplicate startup was rejected and the running server reused. No disabled tests or SQL/Auth rerun. Browser network is mocked, not production proof.

Publishing/merging passing work remains authorized; PR48 stays draft pending diagnosis and passing Vercel preview. Check latest head/status. Prior logs require unavailable Vercel access and user has not supplied the build error. Main last verified2073ff7; PR46/47 already merged. No production SQL/deployment or force push. Counts42 locally complete/19 partial/10 missing;28/29 remain partial for general editing and other-engine capabilities. List all decision numbers each delivery. Prior checkpoints below are historical.

# Visual polynomial term builder checkpoint

Current branch integration/approved-work-20261123, PR48; previous verified remote57202be. Implementation **e86ddca** advances28/29 with a visual single-term builder (bounded integer coefficient, x/t, power0–8), escaped React preview and explicit insertion into the existing selection/caret flow. Arabic/Persian digits are supported; fractions/scientific notation/out-of-range coefficients are rejected without rounding. No grading, hidden-key, math algorithm, SQL/RPC/Edge or storage change. General math editing and other-engine palettes remain partial.

Read [PRACTICE_TERM_BUILDER](../approved-specifications/PRACTICE_TERM_BUILDER.md). PASS:2580 Vitest/277files,36 Python,8 guard cases, workspace types, architecture/math/module checks, generated artifact and Vite build.41 focused cases including11 new, with actual polynomial-parser assertions.4 Chromium scenarios Arabic/English390/1280; Arabic mobile preview reviewed. Browser revealed a select/label accessible-name issue: separate htmlFor labels fixed it; focused cases and final app types rerun. Old textbox tests now select Answer by its name after adding the coefficient input. No disabled tests or SQL/Auth rerun. Browser/provider fixtures do not establish production readiness.

Publication and merging passing work remain authorized, but PR48 stays draft pending diagnosis/passing Vercel preview. Check latest head; prior preview failure logs require unavailable Vercel access and user has not supplied them. Main last verified2073ff7; PR46/47 merged. No production SQL/deployment or force push. Counts42 locally complete/19 partial/10 missing; list all decision numbers in each delivery. Older checkpoints below are historical.

# Polynomial input palette checkpoint

Current branch integration/approved-work-20261123, PR48; previous verified remote38db1ac. Implementation **f89648b** advances decisions28/29 with a polynomial symbol palette in AI Practice written answers. Read [PRACTICE_POLYNOMIAL_PALETTE](../approved-specifications/PRACTICE_POLYNOMIAL_PALETTE.md). Inserts parser syntax at selection/caret, preserves unsupported typed text, explains verifier limits, refuses overflow without truncation, respects disabled fieldsets and never submits the form. No math algorithm, grading, hidden-answer, RPC, SQL or storage contract changes. Neither a general visual editor nor all-engine keyboard is complete.

Verification PASS:2569 Vitest/276files,36 Python,8 module guard tests, workspace types, architecture/math/module checks, generated artifact check and Vite build.30 focused input/session cases including7 new;4 final written-answer Chromium scenarios, Arabic/English at390/1280, now exercise palette insertion and overflow-free layout before save/recovery. Arabic mobile screenshot reviewed. Initial focused run lacked local test env variables; corrected configuration and rerun passed. No disabled tests. No SQL/Auth rerun; browser network is fixture-only.

Publishing and merging passing work remain authorized. PR48 stays draft until its unresolved Vercel preview failure is diagnosed and passes; no Vercel credential/log access has been supplied. Check the latest SHA/status before resuming. Production migrations/deployments remain unauthorized. PR46/47 already merged at main2073ff7. Counts remain42 locally complete,19 partial,10 missing; report all decision numbers each delivery. Older checkpoints below are historical.

# Live action isolation checkpoint — 2026-11-23

Current branch integration/approved-work-20261123, PR48. Previous verified remote head09ccd20; implementation commit **73f4e3e**. Read [LIVE_ACTION_ISOLATION](../approved-specifications/LIVE_ACTION_ISOLATION.md). Decision57 advances but remains partial: asynchronous actions are scoped to a connection generation, old pending work cannot lock/unlock the new room or raise stale errors, and send acknowledgments preserve edited/new-connection chat drafts. No server permission or schema changes; no new local chat storage.

Verification PASS:27 lecture tests (5 new), full2562 Vitest/275files,36 Python,8 module guard cases, workspace types, architecture/math/module checks, generated artifact check and Vite build. No SQL/native Auth/browser rerun for this client-only behavior change; do not reuse previous batch counts as new runs. Provider is mocked, not a real LiveKit deployment.

Publication/merge authorization persists. PR48 remains draft because prior Vercel previews failed and logs require unavailable access; check the latest head after publication. PR46/47 already merged; main last verified2073ff76bc71ce45e60300cb66d7ef8d209ed0b5. No production SQL/deployment or force push. Totals remain42 locally complete,19 partial,10 missing; every final delivery lists all decision numbers by status. Historical checkpoints follow.

# Integration and live recovery checkpoint — 2026-11-23

Current branch **integration/approved-work-20261123**, PR **48**. The user's current explicit instruction authorizes normal pushes and merging passing changes into main; it supersedes older local-only checkpoints below. Production Supabase migrations, writes and deployments remain prohibited without separate explicit approval. Preserve every branch and all existing work; no force pushes.

Read [integration report](../approved-specifications/INTEGRATION_2026-11-23.md), [71-decision implementation audit](../approved-specifications/DECISION_AUDIT_2026-11-23.md), branch inventory and migration comparison. 66 actual remote branches before publication (origin/HEAD excluded), 13 local branch refs, eleven unpublished commits were inventoried. Account-wide Codex task/session enumeration is unavailable; do not claim other workspaces were examined.

PR46 merged at **2073ff76bc71ce45e60300cb66d7ef8d209ed0b5**, and GitHub confirms PR47 indirectly merged. Main files are byte-identical to prior eb8cb73 (tree69ac83492fe459e02f6ab120f362ece78ab27faa). Local fe10ac0 reconciled historical conflicts while preserving f0121b8; d2e9c7f incorporates the new main history without changing tested application content.

**e6b50c0** advances decision57: serialized room shutdown, fresh server admission on reconnect, duplicate-event suppression, bounded1/2/4-second retries, explicit manual retry, cancellation/late connection cleanup, devices off until explicit activation.14 new tests. Decision57 remains partial pending a configured real provider; no LiveKit deployment or recording claim.

Verification PASS:2557 Vitest/275files,36 Python,8 guard tests, all workspace types, architecture/math/module guards, generated artifact check and Vite build.22 lecture cases and final app types rerun after strengthening the cleanup guard.390 isolated SQL tests (293 academic,39 audit,58 university);24 native local Auth/JWT/PostgREST cases;6 populated upgrade cases;38 Chromium scenarios with fixture HTTP. No disabled tests. Initial conflict-state run was superseded by clean successful reruns.

**PR48 is draft, published but not yet merged at this checkpoint.** Vercel preview on e6b50c0 failed despite successful local build. Logs require Vercel access (API403, no configured token); user was asked for the error text. Do not silently bypass the unresolved preview failure for new code. PR46's content-identical history merge is separate and already verified. Check subsequent PR48 status before resuming; pushing these reports may trigger a new preview.

Supabase read-only project rspdfdrmswixcmpozgzr:54 recorded migrations through logical0056,32 exact text comparisons, earlier split/missing statements carefully distinguished. Six timestamped local migrations are absent; no reapply/repair/db push. Only ai-tutor-chat, ai-tutor-index and ai-practice-generate are deployed. Local PostgreSQL16 versus production17.11 is a stated test limit. Publishing code does not establish production readiness.

Decision totals remain **42 locally complete,19 partial,10 missing**. Every delivery must list decision numbers by status and distinguish published/merged/deployed.72–80 unapproved. Preserve old checkpoint history below; its publication restrictions and migration availability statements are historical.

## Preserved previous checkpoints

# Recovery cell style merge checkpoint — 2026-11-22

Current branch **feature/approved-sheets-cell-style-merge**, based on **3745d4a**. Read-only remote main check remains **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Preserve all earlier local packages. Local development/tests only; no push, PR, merge, production SQL or deployment. No schema, authorization or dependency changes.

Read [SHEETS_CELL_STYLE_MERGE.md](../approved-specifications/SHEETS_CELL_STYLE_MERGE.md) and PROGRESS.66/70 remain partial. Three-way owner recovery merge now handles raw cell input and individual style properties independently. Raw edits plus formatting and different style fields can merge; competing same-field values reject atomically. Reset-to-default and explicit false stay distinct. Each border object remains atomic; whole-cell deletion versus an edit still conflicts. Multiple conflicting properties count as one cell location. Computed/error caches remain excluded and existing recalculation runs after merge.

Formatting an absent cell materializes raw:'' in the actual reducer; merge treats that as unchanged empty input so a typed value can combine with the formatting. This does not permit resurrection of a deleted existing cell. Real reducer tests cover both existing and previously absent cells. Earlier whole-cell atomicity notes are historical; structure/CAS/ownership/receipt/recovery protections remain unchanged.

Verification PASS: full suite2542 Vitest cases/273files, followed by final53 focused cases including one additional absent-cell case (2543 distinct cases,7 new). Final application TypeScript rerun PASS after that adjustment; workspace TypeScript, architecture/math/module guards,8 guard tests, generated artifact check, Vite build and36 Python tests PASS.8 Chromium scenarios PASS:4 explicit same-cell raw/style merge and4 reconnect regression,390/1280 Arabic/English. No final failures.

One focused fixture incorrectly removed baseline bold while describing an independent edit; fixed its baseline, preserved reset semantics. The absent-cell case was added after the broad run started and the final focused group was rerun. Browser transport is mocked; no new SQL/production audit claims. Existing PDF.js/Vite warnings remain. No disabled tests.

Progress remains **42 complete locally,19 partial,10 missing**. Every development delivery must list all decision numbers grouped by completion state and identify the batch's progress. No direct collaboration/server history/retention policy added.72–80 outside scope. Commit identity is obtained from Git rather than embedded in its own contents.

## Preserved previous checkpoints

# Recovery presentation merge checkpoint — 2026-11-22

Current branch **feature/approved-sheets-layout-merge**, based on **d460f1f**. Read-only remote main check: **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Preserve all local packages; local development/tests only. No push, PR, merge, production SQL or deployment; no schema, authorization or dependency changes.

Read [SHEETS_LAYOUT_MERGE.md](../approved-specifications/SHEETS_LAYOUT_MERGE.md) and PROGRESS.66/70 remain partial. Explicit owner recovery merge now combines independent sheet names, per-column widths and per-row heights alongside atomic cell edits. Same-setting competing edits or resulting case-insensitive duplicate sheet names reject the whole merge with a bilingual layout conflict. Resetting a dimension to default is a real deletion. Sheet order/identity, grid dimensions, merged ranges, validation/filter/conditional formatting and other settings still require unchanged structure.

Corrected an existing merge limitation: WorkbookData.version is the reducer mutation counter, not a schema version or server CAS revision. Real edits increment it, so previous equality checks incorrectly rejected safe merges. Actual structure stays guarded; merged counter becomes max(base,local,remote)+1 with safe-integer bounds. A test uses real reducer commands with differing counters and verifies dependent formula recalculation. Storage identity checks and server CAS/receipts remain unchanged.

Verification PASS:2536 Vitest cases/273files, including46 focused cases and9 added cases. Workspace TypeScript, architecture/math/module guards,8 guard cases, generated artifact drift check, Vite build and36 Python tests PASS.8 Chromium scenarios PASS:4 explicit merge with differing editor counters/names/dimensions and4 reconnect regression,390/1280 Arabic/English. No final test failures or disabled tests.

Browser HTTP is mocked; no SQL/native Auth/production audit claims for unchanged server contracts. Existing PDF.js/Vite warnings remain. The previous blanket presentation/version restrictions below are historical and superseded by this batch. No direct collaboration, server history, participant retention or local expiry added.

Progress remains **42 complete locally,19 partial,10 missing**. Every development delivery must list all decision numbers by complete/partial/unimplemented and identify the batch's progress.72–80 outside scope. Commit identity comes from Git rather than embedding its own hash.

## Preserved previous checkpoints

# Recovery conflict details checkpoint — 2026-11-21

Current branch **feature/approved-sheets-conflict-details**, based on **a48f90f**. Read-only remote main check remains **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Preserve all prior local packages. Local development/tests only; no push, PR, merge, production SQL or deployment. No SQL, authorization or dependency changes.

Read [SHEETS_CONFLICT_DETAILS.md](../approved-specifications/SHEETS_CONFLICT_DETAILS.md) and PROGRESS. Decisions66/70 advance but remain partial. Explicit recovery merge now reports identity, structure, rename or cell overlap separately. Cell conflicts carry total count and at most10 locations, ordered by sheet/row/column, with sheet name and A1-style address only. No raw/computed cell content in diagnostics. Atomic rejection and existing CAS/ownership/recovery behavior remain unchanged; no partial save or overwrite selection.

RecoveryConflictDetails renders escaped names and bilingual messages, bounded scrolling and keyboard focus, and clears with the next operation. Structural changes still need manual review; rename conflict is reported before cell comparison. No interactive per-cell resolution or direct collaboration/server history added.

Verification PASS:2527 Vitest cases/273files, including37 focused merge/workspace/report cases and8 new cases. Workspace TypeScript, architecture/math/module guards,8 guard tests, generated artifact check, Vite build and36 Python tests PASS.8 Chromium scenarios PASS:4 explicit merge/conflict report and4 reconnect regression,390/1280 Arabic/English. Arabic mobile screenshot reviewed; no overflow or executable markup. No final failures.

One focused test setup originally deleted a cell instead of restoring its baseline value; corrected fixture, retained deletion conflict semantics. No disabled tests. Browser transport is mocked; no new SQL/native Auth claims for unchanged contracts. Existing PDF.js/Vite warnings remain. Every development final response must list decision numbers grouped as complete/partial/unimplemented and state which decisions this batch advanced.

Progress remains **42 complete locally,19 partial,10 missing**.66/70 still partial, as is59;72–80 outside scope. Commit identity comes from Git rather than embedding its own hash.

## Preserved previous checkpoints

# Owner reconnect checkpoint — 2026-11-20

Current branch **feature/approved-sheets-reconnect**, based on **96e0f1f**. Read-only remote main check: **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Local work/testing only; preserve prior local packages. No push, PR, merge, production SQL or deployment. No migrations or dependency changes.

Read [SHEETS_RECONNECT.md](../approved-specifications/SHEETS_RECONNECT.md) and PROGRESS. This advances70 and improves the66 recovery foundation; both remain partial. An open owner session retries a classified network-failed save on browser online, with existing identity checks, pending request identity and CAS. Duplicate events do not parallelize saves. Permission/invalid/conflict/unknown errors, unfinished cell drafts and disposed editors never auto-retry. online is only a retry hint; failures remain visible, and manual retry remains available if another operation is active. No automatic conflict merge or recipient retention is introduced.

Owner storage recognizes the installed SDK isAuthRetryableFetchError for auth transport failures without treating rejected identity as network. Only confirmed server acknowledgment advances the session merge base; newer pending edits/drafts are journaled with that base. Failed saves never advance it. A disposed session ignores a late acknowledgment so it cannot rewrite another editor's journal. This supersedes the previous checkpoint's fixed session-base limitation, preserving historical documentation below.

Verification PASS:2519 Vitest cases/272files,52 focused cases included (8 new), workspace TypeScript, architecture/math/module guards,8 guard cases, generated artifact check, Vite build and36 Python tests.5 real isolated local Auth/JWT/PostgREST cases PASS.8 Chromium scenarios PASS:4 reconnect and4 existing explicit merge,390/1280 Arabic/English. No final failures or disabled tests.

Current Supabase changelog/getUser documentation and installed SDK error classifier reviewed. Browser uses fixture HTTP; native Auth testing uses isolated local services, not production. A duplicate Vite startup found5175 occupied; browser tests reused the existing local server for this checkout. Existing PDF.js/Vite warnings remain. No new SQL/advisor/production claims.

Progress remains **42 complete locally,19 partial,10 missing**. EVERY development delivery must list decision numbers grouped as complete/partial/unimplemented, and identify this batch's progress.70 still lacks local expiry/recipient retention/broader reconnect merge;66 lacks direct collaboration and server history;59 still partial.72–80 are outside scope. Commit identity is established through Git rather than embedded in its own contents.

## Preserved previous checkpoints

# Owner recovery merge checkpoint — 2026-11-20

Current branch **feature/approved-sheets-recovery-merge**, based on **97f325e**. Read-only remote main check remains **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Preserve all previous local packages; local development/tests only, no push, PR, merge, production SQL or deployment. No SQL or dependency changes in this batch.

Read [SHEETS_RECOVERY_MERGE.md](../approved-specifications/SHEETS_RECOVERY_MERGE.md) and PROGRESS. This advances decisions66/70 without completing either. New owner recovery records carry a validated original base; old records remain recoverable without inventing one. Explicit Merge with latest reads current ownership/revision through a separate existing storage adapter, merges non-overlapping atomic cell changes, recalculates through the existing reducer and saves with existing CAS. Any overlap/structural change leaves the original untouched. A save race retains original and merged recovery; old records are removed only after acknowledgment and unchanged-record comparison. No shared-recipient retention rights or collaborative editing are added.

Structural changes are deliberately unsupported; atomic cells include formatting/deletion. Derived computed/error caches are ignored. Workbook rename merges only when unambiguous; local active-sheet selection is retained. Original session base is conservative across repeated saves. Extra local storage may hit quota; existing failure handling blocks unsafe saving. Retention duration, broader reconnect automation, participant retention authorization and server version history remain pending.

Verification:2511 Vitest/272files,12 added cases, workspace TypeScript, architecture/math/module checks,8 guard cases, generated artifact check and Vite build PASS.36 Python tests PASS after rerun outside sandbox (local TestClient stalled inside it).5 real local Auth/JWT/PostgREST tests PASS.4 Chromium merge scenarios PASS (390/1280, Arabic dark/English light); mobile Arabic screenshot reviewed. 4 additional owner-file/editor Chromium regression scenarios PASS (8 browser scenarios total). Browser HTTP uses fixtures; native Auth tests are real local services. Initial deletion fixture corrected to actually remove a cell; browser fixture origin corrected to match its synthetic auth key. No tests disabled. Earlier auto-review usage limit temporarily blocked a browser invocation, resolved after environment resume. Existing PDF.js/Vite warnings remain. No new Supabase advisor run required for unchanged SQL; prior baseline warnings remain historical, not a current hosted audit.

Progress remains **42 complete locally,19 partial,10 missing**. User explicitly requests that EVERY development delivery list the numbers of completed, partially implemented and unimplemented decisions, plus which decisions this batch advanced. Preserve this reporting requirement.72–80 remain outside authorization. Commit identity is established through Git, not embedded in its own contents.

## Preserved previous checkpoints

# Y-Sheets library checkpoint — 2026-11-18

Current branch **feature/approved-sheets-library** starts from local trash checkpoint **9bd9832**, preserving all earlier local packages. Read-only remote main check: **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Local development, migrations and tests only; no push, PR, merge, production SQL or deployment. Historical instructions below do not override this scope.

Read [SHEETS_LIBRARY.md](../approved-specifications/SHEETS_LIBRARY.md) and PROGRESS. Decision30 adds on-demand real saved-cell previews and private manual categories for files/folders, completing the existing Grid/List, name search, sorting, pins, favorites and folders. Preserve the approved cyan identity, editor, math algorithms, routes and prior ownership/sharing behavior.

Additive migration **20261118162757_sheets_library.sql** provides private forced-RLS categories and owner-only RPCs with fixed search_path. Category CAS is independent of content/location/access revisions. Labels survive private trash, restoration increments their revision, and purge/expiry removes them. Mandatory audit excludes label/cell text; failure rolls back changes. Old browse RPC remains unchanged; new browse applies category filtering before pagination. Populated upgrade must preserve existing files, folders, grants, receipts, trash snapshots and history.

Preview RPC returns only24 saved raw cells A1:D6 from the active sheet, each truncated to160 codepoints; formulas are displayed as entered, never computed or executed. Requires active owner identity and exact content revision; shared recipients and other administrators cannot use it. UI fetches only on request, keeps data in memory, clears on offline/list refresh and ignores late responses after owner/file/unmount changes. It is a bounded preview, not a rendered workbook or all-sheet export.

Verification PASS:2499 Vitest tests/271files (19 focused directory/library cases included),293 academic SQL/RLS cases (13 library cases included),1 populated library upgrade,39 audit cases,24 native local GoTrue/JWT/PostgREST cases,36 Python tests, workspace TypeScript, architecture/math/module guards,8 guard cases, generated artifact drift and Vite build. Chromium:12 scenarios (4 library +4 trash +4 owner-file/editor). Browser network uses fixtures; SQL/native Auth are real local services. No final test failures; no production or load validation.

Supabase CLI2.89.0 security advisors completed on isolated TLS PostgreSQL16. Two baseline WARNs remain: mutable search_path for0010 enforce_student_only_study_year and uuid-ossp in public from test bootstrap. No new library objects flagged; this is not a warning-free or hosted audit. Existing PDF.js/Vite warnings remain. Initial typecheck caught an unsupported Testing Library query option in a new test; corrected and full verification restarted, no disabled tests. Arabic mobile preview screenshot inspected.

Progress: **42 complete locally,19 partial,10 missing**.59/70 retention/offline merge and66 collaboration/history remain incomplete;72–80 outside authorization. Separate launch needs ordered migrations, Staging and scale validation, plus the previously documented trash maintenance scheduler. Preserve prior local work. Commit identity is established through Git rather than embedded in its own contents.

## Preserved previous checkpoints

# Y-Sheets private trash checkpoint — 2026-11-17

Current branch **feature/approved-sheets-trash** starts from local inheritance checkpoint **9b86e52**, following direct sharing **dd8e539**, folders **d8c79a4** and written answers **a66d55b**. These packages remain unpushed/unmerged. Read-only remote main check still found **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. Local development/migrations/tests only; no push, PR, merge, production SQL or deployment. Historical permissions below do not supersede this checkpoint.

Read [SHEETS_TRASH.md](../approved-specifications/SHEETS_TRASH.md) and PROGRESS. Decisions47/55/63 implement owner-private30-day trash for files/subtrees, metadata-only trash paging, explicit restore/purge confirmations, preserved identifiers/internal tree, and restoration at private root with all former grants revoked. Manual grant review/re-enable uses the existing sharing panels. Moving a restored item into shared folders retains the prior inheritance warning. Shared recipients lose server access when deletion commits; UI revalidation remains bounded polling/focus/save, not instant push.

Additive local migration **20261117211046_sheets_trash.sql** introduces private forced-RLS trash_entries/lifecycle. Active rows are removed into a private snapshot under owner-tree and sorted file locks. Restoration increments content/organization/access revisions; fences reject old owner receipts, pending saves and reused deleted folder IDs. Old delete RPC now delegates to trash. Purge erases archived payload/name while retaining only identity/lifecycle/audit metadata. Existing files/grants/receipts/history are unchanged on upgrade. Mandatory audit excludes file/folder names and content; failure rolls back domain changes. No math/editor/route/theme/dependency changes.

Expiry is checked on restore; owner listing also purges expired archives. Service-only maintenance handles200expired entries with SKIP LOCKED. The migration schedules it every5minutes if pg_cron is already installed, otherwise emits NOTICE. **Before a separately authorized launch, enable/verify pg_cron scheduling or configure a trusted service scheduler and monitor backlog.** Tests exercise actual expiry/purge logic, not a live cron daemon or production. Physical purge may lag until maintenance; restore is denied at deadline. Snapshot/tree size and scale remain unbenchmarked. Owner local recovery remains under existing ownership; old writes to restored originals are fenced.59/70 remain partial,30 needs preview/classification,66 broader collaboration/history;72–80 unapproved.

Verification:2490 Vitest/270files,19focused UI cases included,20distinct native local Auth/JWT/PostgREST (16previous cases plus4trash cases rerun after Docker setup failure),12Chromium scenarios (4trash+4inheritance+4owner editor). Final PASS:280 academic SQL/RLS, final16 trash SQL rerun after partial indexes (included in the280),1 populated trash upgrade,39 audit tests,36 Python, workspace TypeScript, architecture/math/module guards,8 guard tests, artifact drift and Vite build. No final test failures. Delivery documentation finalized after environment resume on2026-11-18; retained test evidence verified without unnecessary reruns. Arabic mobile screenshot reviewed. Browser matcher corrected to the actual Arabic wording; existing editor harness required its Playwright module environment variable. Docker ran out of space before trash Auth setup; only documented orphan anonymous volumes from this batch and the prior inheritance tests were removed. Test cleanup now removes disposable volumes with rm -fv;4Auth trash cases passed afterwards. No disabled tests.

Supabase security advisors completed on an isolated TLS-enabled PostgreSQL16 fixture using CLI2.89.0 and minimal temporary config. Two baseline warnings remain: mutable search_path on0010 enforce_student_only_study_year, and uuid-ossp in public from the test bootstrap. No new trash objects were flagged; do not claim a warning-free or hosted audit. Earlier advisor connection failure is superseded for this local fixture. Browser network is mocked; local SQL/native Auth are real. Existing PDF.js/Vite warnings remain.

Progress: **41 complete locally,20 partial,10 missing**. Preserve all previous local packages. Commit hash is established through Git, not embedded in its own contents.

## Preserved previous checkpoints

# Y-Sheets folder inheritance checkpoint — 2026-11-17

Current branch **feature/approved-sheets-inheritance** starts from local direct-sharing checkpoint **dd8e539**, following folders **d8c79a4** and written answers **a66d55b**. All remain unpushed/unmerged. Read-only remote main check still found **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. This continuation authorizes local development, migrations and testing only; no push, PR, merge, production SQL or deployment. Earlier historical scope does not supersede this checkpoint.

Read [SHEETS_INHERITANCE.md](../approved-specifications/SHEETS_INHERITANCE.md) and PROGRESS. Decisions51/54/62 now provide independent folder view/edit grants, inherited access for current/future descendants, atomic file/subtree moves, revocation preserving independent grants, warning confirmation, and owner-only source-folder explanations. Edit wins among valid sources; revoking one source does not deny another. Direct file grants remain independently managed. Existing host/editor/storage APIs, content CAS, math algorithms and routes are preserved.

Additive local migration **20261117130556_sheets_inheritance.sql** adds private folder_shares and derived effective_shares, with forced RLS and no direct client/service grants. Triggers recompute access atomically with the source mutation and mandatory audit. Shared read/save and direct grant mutation take the owner-tree lock before the file lock, preventing saves waiting on committed revocation/moves from bypassing changed access. Effective revisions/tombstones invalidate old sessions and replayed receipts, including move-out/move-back. Existing direct grants retain their initial session revision during upgrade; no implicit folder grants, content rewrite or audit/history changes.

Shared sessions still use memory only, close on failed access verification, and cannot export/recover locally. UI revalidation remains15seconds/focus/visibility plus every save, not instant push; already delivered bytes cannot be reclaimed. A source change invalidates the old session even if another independent grant still gives access; reopening uses current permission. Whole-owner-tree recomputation/locking needs production scale measurement before a separately authorized launch.59/70 remain partial for broader retention/offline merge; trash47/55/63 and broader library30 remain next work;72–80 unapproved.

Verification:2481 Vitest/269files,25 focused UI cases included,14 focused inheritance SQL cases,16 native local GoTrue/JWT/PostgREST,36 Python,12 Chromium scenarios (4inheritance+4direct sharing+4folders), workspace TypeScript, architecture/math/module guards,8 guard cases, artifact drift and Vite build PASS. Full academic SQL:263 PASS, followed by final14 inheritance cases after migration-lock hardening (one additional catalog case;264 distinct). Populated inheritance upgrade:1 PASS; audit:39 PASS. The upgrade freezes direct grants before the initial derived snapshot; the refresh helper also takes the tree lock defensively. No final test failures. Arabic mobile screenshot inspected. First focused UI invocation needed test environment variables and waiting for initial panel load; fixed, no disabled tests. Local DB/Auth are real, browser HTTP uses fixtures. Supabase CLI advisors could not connect to the non-TLS isolated DB even with sslmode override; explicit catalog ACL/RLS/search_path and adversarial role/concurrency tests pass, but do not claim advisors passed. Existing PDF.js/Vite warnings remain.

Progress: **38 complete locally,20 partial,13 missing**. No hosted deployment/load validation. Commit hash is established through Git, not embedded in its own contents. Preserve all prior local packages.

## Preserved previous checkpoints

# Y-Sheets direct sharing checkpoint — 2026-11-17

Current branch **feature/approved-sheets-sharing** starts from local folders checkpoint **d8c79a4**, which follows written answers **a66d55b**. These packages remain unpushed/unmerged. Read-only remote main verification found **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. User authorized local development and tests; no push, PR, merge, production SQL or deployment in this continuation. Historical scope below does not supersede this checkpoint.

Read [SHEETS_SHARING.md](../approved-specifications/SHEETS_SHARING.md) and PROGRESS. Decision50 now supports owner-confirmed direct file sharing by exact nine-digit account number, view/edit grants, revocation, and a current-recipient file list. Owner/Admin roles cannot bypass personal ownership. Shared editing uses the existing YSheetsHostAdapter and the original workbook CAS revision; no silent rebase, ownership transfer, reshare, rename, move or delete for recipients. New additive local migration **20261116144657_sheets_sharing.sql** provides RPC-only private tables, current-session checks, grant revision CAS, serialized save/revoke/delete and audited grant metadata without file names/content. Old receipts cannot bypass a revoked or changed grant.

Shared sessions keep pending edits only in memory, exclude RecoveryJournal/localStorage/downloads and system clipboard writes, and close when access cannot be verified. Access is checked at every save, every15seconds, focus and visibility. Server denial is serialized immediately; UI is polling/event-based and cannot reclaim already delivered bytes. Conflict retains in-memory edits without automatic retry/rebase; navigation asks to discard them. Decision59 is partial. Folder inheritance51/54/62, trash47/55/63, broader retention and offline merge remain unfinished.72–80 remain unapproved.

Final verification PASS:2477 Vitest/269files plus final12-sharing rerun (one additional case;2478 distinct),250 academic SQL/RLS (15sharing),13 native local Auth/JWT/PostgREST,39 audit tests,1 populated sharing upgrade,36 Python and12 Chromium scenarios (4sharing+4folders+4owner editor). Architecture/math/module guards,8 guard cases, workspace types, artifact drift and Vite build passed. Browser caught and fixed a committed-draft save-status bug; regression added. SQL test audit-column names corrected. No disabled tests or final failures. Local DB/Auth are real; browser HTTP is fixture-based. Arabic mobile screenshot inspected. No hosted deployment, load or cost verification. See report for limitations and commands.

Progress: **35 complete locally,20 partial,16 missing**. Keep both earlier local packages; do not repeat them. The new commit hash is established through Git, not embedded in its own contents.

## Preserved previous checkpoints

# Y-Sheets folder organization checkpoint — 2026-11-16

User requested continued development of the approved decisions. Current branch **feature/approved-sheets-folders** starts from local written-answer checkpoint **a66d55b**; both packages are unpushed/unmerged. Main is unchanged at **eb8cb7358b96866dcfaf7bdeb1e892881930545d**. No push/PR/merge/production SQL/deployment is authorized for this continuation. Historical instructions below do not change that scope.

Read [SHEETS_FOLDERS.md](../approved-specifications/SHEETS_FOLDERS.md) and PROGRESS. Decision43 implements nested owner-private folders, cycle-safe moves, rename, global literal name search, favorites, pins, sort and paging. Existing YSheetsHostAdapter/editor/save/recovery remain. Organization metadata has separate CAS revisions; moving/flagging never rewrites workbook content or save receipts. Old files remain at root without a backfill. Names/content are excluded or redacted from mandatory audit events. The browser retains creation identity after lost acknowledgements, handles stale revisions explicitly, refreshes on focus and clears protected metadata on denied access.

Additive local migration **20261116141052_sheets_folders.sql**, two owner-scoped RPCs and RPC-only RLS tables. Owner tree advisory lock plus composite parent ownership prevents concurrent cycles/cross-account moves; no arbitrary depth cap. No third-party provider/dependency or new editor. New workbooks start at root. Folder deletion is intentionally unavailable until47; existing file deletion retains its explicit permanent-delete confirmation.

Final PASS:2463 Vitest/268files plus final10-directory rerun (2 additional cases;2465 distinct),235 SQL/RLS,9 native local Auth/JWT/PostgREST,39 audit tests,1 populated upgrade preserving files/receipts/audit,36 Python,8 Chromium scenarios. Workspace TypeScript, architecture/math/module guards,8 guard tests, artifact drift and Vite build passed. Fixed test matcher/types and audit schema inventory; no disabled tests or final failures. Exact evidence is recorded in the linked report. Local SQL/Auth are real; browser network is fixture-based. No hosted deployment/load verification. Progress after this group: **34 complete locally,20 partial,17 missing**.30 remains partial for real content previews/classification,68 for broader events;50/51/54/62 sharing and47/55/63 trash remain next dependency groups.72–80 remain unapproved. Preserve both local packages and do not repeat their implementation.

## Preserved previous checkpoints

# Written polynomial answers checkpoint — 2026-11-15

Current branch: **feature/approved-practice-written-answers**, based on merged main **eb8cb7358b96866dcfaf7bdeb1e892881930545d** (PR45). The user authorized this first local code/migration/test batch after the attachment's initial read-only review. **No push, PR creation, merge, production SQL or deployment is authorized by this batch.** Old push/deploy instructions and unmerged-branch statuses below are historical, not current authorization. Preserve this checkout and changes.

Read [PRACTICE_WRITTEN_ANSWERS.md](../approved-specifications/PRACTICE_WRITTEN_ANSWERS.md) and PROGRESS. Written integer-polynomial answers now supplement existing verified derivative/antiderivative multiple-choice questions. Bounded text adapter uses the existing engine; unsupported answers remain pending and excluded from scoring. Server-only grading, delayed feedback, CAS, current role/section/source/engine checks, and assigned human review are retained. Written text stays in page memory until acknowledged server save; no raw answer in localStorage/audit. No new math algorithm, general free-form grading, LLM cost or replacement editor.

New additive migration **20261114053306_practice_written_answers.sql** and Edge **ai-practice-answer**, plus updated **ai-practice-recheck**, are local-only. Existing history/results/plans are preserved. Read-only production inventory in this session found54 actual ledger entries through0056 (0031/0032 gaps intentional) and only ai-tutor-chat, ai-tutor-index, ai-practice-generate deployed on rspdfdrmswixcmpozgzr. Prior UNKNOWN ledger/prerequisite statuses below are superseded. Missing deployed recheck and lecture-access remain deployment gaps, not fixed by local tests.

Final verification:2454 Vitest/267files plus final18-worker rerun (one new case;2455 distinct),220 academic SQL/RLS,136 distinct local native Auth/JWT/PostgREST cases plus final5-written rerun,39 audit SQL,1 populated written upgrade,36 Python and12 Chromium cases. Workspace TypeScript, architecture/math/module guards, artifact drift and Vite build passed. Python HTTP needed socket-capable execution and local uvicorn setup; final36 passed. No final failures. Detailed evidence and limits are recorded in the linked report. Browser responses are fixtures; local PostgreSQL, native Auth/JWT/PostgREST and math artifact are real. Hosted Edge/provider/staging, load and cost validation remain unproven. Progress stays33complete locally/20partial/18missing:18/21 expanded but partial;17/15 unchanged;72–80 unapproved. Review the recorded local evidence before any separately authorized launch, and do not repeat prior feature packages.

## Preserved previous checkpoints

# Bounded antiderivative verification checkpoint — 2026-11-03

User asked to continue implementing approved decisions1–71. Started clean on verified **feature/approved-topic-performance 2ff7f1a41fcbc9f12b2ffc88aba20cb071bc925b**; main remains **9327493e96d6c8b697fc155de057aa7321224393**. Current group is **feature/approved-practice-antiderivatives**, stacked on that unmerged prerequisite0055. Do not reset, discard, recreate worktrees or automatically merge this new package. Final SHA is established through Git/ls-remote, not self-reference.

Read `docs/approved-specifications/PRACTICE_ANTIDERIVATIVES.md`, prepared PR body, PROGRESS and MIGRATION_STATUS_2026-11-03. Extends18/17 with bounded integer-polynomial indefinite integrals: existing DerivativeEngine differentiates all four candidates, requires one exact coefficient match, absorbs option constants into C, and generates bilingual LaTeX/steps. No algorithm changes, numerical sampling or model-supplied key/explanation. Fractional/general/definite integrals and free-form grading remain unsupported. Existing derivative behavior stays compatible. No new page/module/dependency/global style; current Tutor/Practice and review UI accept both verifier versions.

0056 is additive/local-only. Private generated antiderivative identity preserves the complete integrand, unlike derivative identity that drops its constant. Current role/section/source/engine guards, locked policy/grants, service-only publisher, empty search_path and private helper ACLs retained. Actor/section advisory lock prevents concurrent equivalent admission; lost acknowledgements are idempotent. Explicit retraining never duplicates within the same session or inflates adaptive distinct samples. Old plans/results/citations/reviews preserved. Scores and evidence still withheld until practice confirmation/self-test submission; human review suspends/overrides engine results. Historical/malformed metadata and generated-column/index DDL locks require production preflight; no broad DB permission was added.

Final verification PASS: **2370 Vitest /265files** (27new), **36 Python**, **204 academicSQL/RLS** (10new), **131 native local Auth/JWT/PostgREST** (6new), **39 auditSQL +1audit upgrade**, **6 populated practice upgrades**, **25 Chromium scenarios** (4new integrals +16sessions/derivative/adaptive/review +5Tutor). Workspace TypeScript, strict architecture/math/module boundaries,8guard cases,server artifact drift and production build all PASS.223focused tests are a subset. Final failures0. Corrected test-only Arabic wording and the expected history for explicit retraining; reran the fullSQL suite. Tutor browser harness needed the prepared Playwright module path, then all5cases passed. No disabled tests. Existing PDF.js,Starlette/httpx andVite chunk warnings remain.

Browser HTTP/provider tests are fixtures; native Auth/JWT/PostgREST, PostgreSQL and the existing mathematical artifact execute locally. Visual Arabic mobile check and explicit browser RTL/LTR/overflow assertions passed. Hosted provider/Edge/Staging is not proven by these tests.

Environment rechecked: published spec2/current/running, only two public runtime variables, secrets/identities/capabilities empty, no DB TCP domains/IP grants or VPN. Production migrations previously authorized but technically blocked; no production writes or Edge deployment. Existing async request for secret administrative DB URL/settings and hostname remains unanswered; do not request authorization again or put secrets in chat. Production ledger UNKNOWN. Inventory54files through0056; historical0031/0032 gaps are intentional/reconciled, never recreate them. Reconcile real ledger/schema before applying only missing verified migrations. Hosted Staging/Edge/provider, load/cost/quality and deployment timing remain PENDING. Vercel Python size issue deferred and untouched.

Git push works. api.github.com is still absent from enforced network allowlist; earlier escalation was cancelled, do not retry or bypass. Prepared PR description and creation link only: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-antiderivatives . No actual PR number claimed. Compare this package to2ff7f1a or review/merge0055 prerequisite first.

Progress remains33complete locally/20partial/18missing/0repair (71total).17/18/21 remain partial outside supported contracts. Next: genuinely broader/supportable/free-form hybrid grading18 and broader history equivalence17, then approved Sheets groups. Do not repeat source/session/review/derivative/equivalence/adaptive/weights/outline/topic-performance or this antiderivative package.72–80 remain unapproved.

## Preserved previous checkpoints

# Trusted topic performance checkpoint — 2026-11-03

User explicitly requested merge to main, all Supabase migrations, and continued development. Normally merged verified **1596143a027cb436186a02f0b72349fcd878f6a0** into **main9327493e96d6c8b697fc155de057aa7321224393**, pushed and verified via ls-remote. Merge tree equals the previously tested1596143; no conflicts/reset/force/worktree/discarded work. Prior chapter branch unmerged statuses below are superseded. Subsequent package is **feature/approved-topic-performance**, from this main; do not automatically merge it.

Read `docs/approved-specifications/TOPIC_PERFORMANCE.md`, its PR body, PROGRESS and `MIGRATION_STATUS_2026-11-03.md`. Decision42 completes locally within current supported verified/human-resolved AI Practice results and trusted source mappings. Existing weighted indicator adds independent unit/chapter/topic views, bounded20group pages and source-qualified identities. Every citation must name exactly the same single entry in the selected dimension. Mixed, overlapping or unmapped evidence remains unclassified. A topic and parent each count once in independent views; never sum the views. No inferred retrospective labels or official course grades, and no reuse of results from invalidated source/outline scopes.

Additive0055 only. Private INVOKER helpers centralize the existing answer eligibility/score rules and validate attribution against current source/outline. Existing unit report delegates to the same rule and retains results. New public STABLE DEFINER reader has empty search_path, current course access, auth.uid-only results, no client actor/score/evidence, and no anon/service grant. No new tables or domain writes. Existing weight changes remain audited. UI is lazy, bilingual, theme/mobile-compatible, clears data on refresh/dimension changes and aborts old requests; existing focus/access revalidation includes detail. Default unit view remains compatible. Math algorithms, quotas, modules, routes, CSS and unrelated features unchanged.

Final verification PASS:2343Vitest/264files (20new),36Python,194academicSQL/RLS (12new),125native local GoTrue/JWT/PostgREST (5new),5populated practice upgrades,39auditSQL+1audit upgrade,37Chromium cases (4new detail+33regression).43focused performance cases are a subset. Workspace TypeScript,strict architecture/math/module boundaries,8guard tests,math artifact drift,production build PASS.0finalfailures. Fixed a test-only ambiguous region selector.0054→0055 compares existing answers/reviews/plans/weights/outlines/audit/old report before and after; no history changes. Browser HTTP is fixture-based; local native Auth/RLS and math artifact are real. Hosted provider/Edge/Staging and scale timings remain PENDING. Existing PDF.js/Starlette/Vite warnings retained; Vercel Python size issue deferred and untouched.

Production migration is authorized but NOT performed. Rechecked published environment twice: current spec2, running, only VITE_SUPABASE_URL/ANON_KEY ready, no administrative DB credential, outbound identity, Supabase connector or TCP DB grant. Sent an asynchronous request to configure secret SUPABASE_DB_URL and publish the environment, and provide hostname only for network configuration; no response/configuration change yet. Do not ask permission again or request secrets in chat. The real production migration ledger/schema has NOT been read; do not claim all local files are missing there. Local inventory has53SQL files through0055, with historical0031/0032 gaps intentionally preserved because their work is reconciled in0037/0041. Once connectivity is ready, reconcile the actual ledger/schema and apply only verified missing prerequisites. No production data/account changes or Edge deployment. Current feature0055 is local-only, not merged.

Git push works. GitHub API remains blocked by the enforced allowlist and the earlier approval cancellation; do not repeat that escalation. Prepared `TOPIC_PERFORMANCE_PR.md`; creation link only https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-topic-performance . No actual PR number claimed. Final feature SHA from Git/ls-remote, not a self-reference.

Progress33complete locally/20partial/18missing/0repair,71total. Keep72–80 unapproved. Next: remaining supported/free-form hybrid grading18 and broader equivalence17, then approved Sheets work. Do not recreate source/session/review/math/equivalence/adaptive/weights/outline/topic-report packages. Production-scale query timing is still required: output pagination bounds payload, not all history scanning. Preserve all current work.

## Preserved previous checkpoints

# Practice chapter/topic scope checkpoint — 2026-11-02

User explicitly authorized merging completed work and continuing. Normally merged verified course-performance **3582a81897dc946150fe38042d77a9865c03013c** (includes adaptive9d5a434) into **main613c8b9de75bb1dbf5ffefe5220d9c2b5b9ced03**, pushed and verified via ls-remote. The merge tree is identical to the previously tested3582a81 tree. No force/reset/worktree or discarded changes. This supersedes prior unmerged statuses below. Subsequent group is **feature/approved-practice-chapter-scope**, from that main; do not automatically merge it.

Read `docs/approved-specifications/PRACTICE_OUTLINE_SCOPE.md`, its PR body and PROGRESS. Decision20 completes locally for indexed PDF scope;22 expands trusted delayed citations. Assigned instructors define bounded chapter/topic names and indexed physical page relationships. Students choose one or more entries in the existing source panel. Server reconstructs page unions and validates source/section/generation/outline version; browser names or extra pages are rejected. Parent topics are constrained to chapter pages. No inferred printed book numbering, OCR, new generator, new module or math algorithm.

Additive0054 only; historical SQL untouched. RPC-only table with forcedRLS and no app/service direct grants, live existing role/assignment locks, CAS+idempotent lost-ack retry, mandatory redacted audit. Current source indexes are checked even after same-generation reindex. Session reads/publication fail closed if selected outline changes; manual page scopes stay compatible. Publication trigger freezes authorized names into private evidence; delayed feedback/source-opening permissions preserved. Old stored sessions/questions/reviews/scores/plans/weights are unchanged by populated0053 upgrade, including manual generated scope hashes and retry creation.

Be explicit about conservative invalidation: even a title correction increments mapping version and makes its older chapter sessions unavailable without deleting them. UI warns before saving. Teacher authors semantic mapping; software verifies actual indexed page membership and provenance, not academic correctness of labels. Maximum50entries,160title characters and existing indexed physical pages1–300. Performance excludes invalidated scopes and counts them unavailable; detailed per-topic/chapter reporting42 remains partial. Free-form/general grading18 and broader equivalence17 also remain pending.

Final verification PASS:2323Vitest/262files (26new),36Python,182academicSQL/RLS (14new),120native local GoTrue/JWT/PostgREST (5new),4populated practice upgrades,39auditSQL+1audit upgrade,33Chromium cases (4new outline+29regression). Workspace TypeScript,strict architecture/math/module boundaries,8guard cases,math artifact drift andproduction build PASS.0final failures.157focused practice cases are a subset. Initial JSON precedence mistakes fixed, missing-page reindex covered, malformed optional citation metadata rejected, browser fixture/selector corrected; final full suite rerun. Actual HTTP uses local Auth/RLS/math artifact; browser HTTP is fixture-based, not hosted proof. Existing PDF.js/Starlette/Vite warnings retained. Known Vercel Python size issue deferred and untouched.

No production migration, account/data change or Edge deployment. Production SQL is already authorized but technically unavailable: environment URL/anon key only, no administrative DB connection/connector or database TCP grant. Do not request authorization again or reveal secrets. Reconcile real ledger/schema and missing0052/0053 prerequisites once access is configured.0054 local-only. Hosted Staging/Edge/provider tests and production-scale timing remain PENDING. Review DDL locks and outline validation/aggregate cost before deployment.

Git push works; GitHub API remains blocked by the enforced network allowlist, with an earlier escalation cancelled. Do not repeat that approval request. Prepared `PRACTICE_OUTLINE_SCOPE_PR.md`; creation link only https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-chapter-scope . No actual PR number claimed. Final feature SHA is established by Git/ls-remote, not self-reference.

Progress32complete locally/21partial/18missing/0repair (71total). Keep72–80 unapproved. Next independent group: complete free-form/supportable grading18 or detailed topic performance42 using the newly trusted mapping; do not redo source/session/review/math/equivalence/adaptive/weights or outline work. Preserve existing architecture, data and unrelated files.

## Preserved previous checkpoints

# Course practice performance checkpoint — 2026-11-02

Latest user request continues approved decisions1–71. Started from a clean checkout and verified remote **9d5a4347a36f677bde03abc354644303b43f3887** on feature/approved-adaptive-practice. Main remains **a31429b51abd67e9a276d9cded42b8c3b5d8ff4d**. New independent group is **feature/approved-course-performance**, stacked on that prior verified feature commit; comparing to main includes0052. Do not automatically merge either subsequent package. Preserve all work and avoid recreating the previous71-decision audit or completed features.

Read `docs/approved-specifications/COURSE_PERFORMANCE.md`, PR body and PROGRESS. Decision42 advances to PARTIAL: a functioning private course practice/self-test weighted indicator with assigned-instructor configuration, CAS/lost-ack safety and required audit. Missing weighted categories expose coverage rather than fabricate zeros. Only released engine-verified/human-resolved results count; pending/excluded/draft/unsubmitted outcomes cannot lower or reveal scores. Each attempt counts including explicit repeats; this is independent of adaptive difficulty's deduplicated20-sample policy. Current user/section/source permissions are rechecked and invalidated source scopes excluded. Browser cannot supply an actor/score, access private helpers or directly mutate weights. No platform-admin content bypass.

Unit attribution uses only unanimous nonnull unit IDs in trusted evidence belonging to this section. Mixed/unmapped sources stay unclassified, not guessed. Precise topic/PDF-chapter mapping20 remains missing; official course exams and instructor student-performance reports are not part of this learning-only indicator. No official grades/completion changed. Existing Tutor integration only; audit UI gets one entity filter. SQL aggregates numeric counts before JSON and returns20unit rows/page with course totals. UI bilingual, theme-compatible, lazy, clears cached results before focus/visibility revalidation, preserves weight drafts through refresh with original revision, and supports explicit reload/page controls. No realtime subscription, persistent score cache, new module, math algorithm, dependency, old migration or global style changes.

New migration0053 is additive, local-only. Three existing practice upgrade modes pass; new populated0052→0053 comparison preserves attempts/reviews/plans/completion. Full verification:2297Vitest/260files (25new),36Python,168academicSQL/RLS (15new),115native local Auth/JWT/PostgREST (5new),3practice upgrade cases,39audit+1audit upgrade,29Chromium cases (4performance+4sources+4adaptive+4manual+4math+4review+5Tutor),workspace TypeScript,strict architecture/math/module boundaries,8guard cases,artifact drift,production build PASS.136focused cases are a subset. Final failures0. Initial exhaustive audit inventory rejected the new table as expected; added its explicit classification without weakening column assertions and reran the complete audit suite. Browser HTTP is fixture-based; native Auth/JWT/PostgREST and existing math artifact run locally. Existing warnings and known Vercel issue remain deferred.

Production migration is already authorized but NOT performed: runtime remains only URL/anon key, no administrative DB connection/connector/network grant. Configure securely and reconcile actual migration ledger before applying missing prerequisites; do not ask for authorization again or expose secrets. No production writes, account edits, Edge deployment or main merge. Hosted Staging/Edge/provider,production-scale timings and role smoke checks PENDING. API GitHub remains blocked; earlier escalation was cancelled, do not repeat that approval request. Git push works. No PR number is claimed; prepared `COURSE_PERFORMANCE_PR.md`, creation link only https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-course-performance . Review just this package against9d5a434 or review/merge the prerequisite first. Final SHA from Git/ls-remote, not self-referenced.

Progress31complete locally/22partial/18missing/0repair (71total). Next: trusted fine-grained topic/chapter metadata20, free-form/additional supported grading18 and remaining equivalence17, then approved Sheets groups. Keep72–80 out of scope. Do not redo source/session/review/equivalence/adaptive/weighted-report work; decision42 is not fully complete because attribution remains coarse.

## Preserved previous checkpoints

# Adaptive practice checkpoint — 2026-11-02

Latest request continues approved decisions1–71. Previous all-branch integration is complete at verified remote main **a31429b51abd67e9a276d9cded42b8c3b5d8ff4d**. This separate package is on **feature/approved-adaptive-practice**; do not automatically merge this subsequent group. Existing work preserved, no reset/force/worktree. Read `docs/approved-specifications/ADAPTIVE_PRACTICE.md`, its PR body and PROGRESS before continuing.

Decision16 is complete locally for supported practice scope. Manual levels remain; adaptive selection uses up to20 distinct released engine-verified/human-resolved exercises within the exact actor/section/source-generation/page/unit/query scope. Under5 samples requests medium; below50% easy,50% to below80% medium,80%+ hard. No inferred PDF chapter mapping or official-grade/difficulty-calibration claim. A private versioned per-position plan is reserved before provider work; retries reuse it despite provider failure, quota rejection or later performance changes. Subsequent positions recompute. Both publishers require a plan for adaptive sessions. Browser writes/worker RPC access are denied, current access/source checks and delayed feedback are preserved. Existing manual state and publishers remain compatible. No math algorithm, dependencies, other feature or global theme changes.

New additive migration0052 only; old SQL untouched. Local populated0051 upgrade proves sessions/questions/answers/reviews/scores preserved except derived scope column. Stored column/index require production lock/volume planning; the20-sample limit does not bound the full history aggregation scan. Plan count is bounded by100positions/session. Policy is a requested difficulty heuristic; hosted provider calibration remains PENDING.

Final verification:2272Vitest/258files (12new),36Python,153academicSQL/RLS (18new),2populated practice upgrades (0050→0051 and0051→0052),39audit+1audit upgrade,110native local Auth/JWT/PostgREST (5new),25Chromium cases (4adaptive+4manual+4math+4review+4sources+5Tutor). Workspace and portable worker TypeScript,strict architecture/math/module boundaries,8guard tests,artifact drift andproduction build PASS.0finalfailures.113focused practice cases are a subset. Browser harness initial exact-label/asynchronous-create assertions were corrected; production code was not changed to hide failures. Native HTTP runs actual Auth/RLS and math artifact; browser/provider fixtures are not hosted evidence. Existing warnings and Vercel Python size issue remain deferred.

Production SQL remains authorized from earlier requests but NOT performed: runtime still only has URL/anon key, no administrative DB connection/connector or DB TCP grant. Secure runtime configuration and real migration-ledger/schema reconciliation are prerequisites. Do not ask for migration authorization again or request secrets in chat.0052 local-only; no Edge deployment. Hosted Staging/Deno/provider quality/cost,production timing and role smoke tests PENDING.

Git push works. GitHub API returns Forbidden under the enforced allowlist; an escalated read request was cancelled. No actual PR was created and no number is claimed. Prepared body `ADAPTIVE_PRACTICE_PR.md`; creation link only: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-adaptive-practice . Final branch SHA is established by Git/ls-remote, not a self-reference in this commit.

Decision table:31complete locally/21partial/19missing/0repair,71total; not production readiness. Next independent work: free-form answers/additional verified operations18,remaining equivalence17,trusted PDF chapter metadata20,weighted performance42. Keep72–80 outside scope. Do not redo completed sources/sessions/reviews/math-equivalence/adaptive work.

## Preserved previous checkpoints

# All-branch integration checkpoint — 2026-11-01

User explicitly requested merging every unmerged branch into main. Started from remote main `ed784c012a01a4522dc2cf59602545c07c615126` in the clean existing checkout, using `integration/all-branches-20261101`. Read `docs/approved-specifications/MERGE_2026-11-01.md` and its REFS.json inventory. Reviewed61remote heads and45local heads. Every captured SHA is an ancestor of the integrated tree; no branch deletion, reset, force push or additional worktree.

Six distinct unmerged heads: practice equivalenceb40067d; APIv2b634813; catalogd10ecb2; academiccaec7a2; RPC conflictsfa9c7e3; native integration0ebcbdd. Equivalence was normally merged. Historical branches used explicit ours-history reconciliation only after proving their implementation was already incorporated: APIv2 tree exactly equals9057222; catalog's three paths exactly matchc1507b0; four academic function bodies equal0041; three conflict function bodies equal0037/0041; all14old HTTP cases and8academic cases remain. Restored3SQL regression cases, lost syllabus assertions and both conflict codes in the concurrent workbook test. Retained original reports and obsolete snapshot script as clearly historical documentation under docs/phase3/archive-20261101. All original commits remain in ancestry.

Do not reintroduce obsolete0031_academic_management or0032_rpc_application_conflicts into the active migrations directory; their contracts are already in0037/0041 and those numbers are occupied. Existing historical SQL was not changed. Runtime source/functions/migrations/dependencies match testedb40067d byte-for-byte after historical reconciliation; only additional regression tests and documentation differ.0051 is included by equivalence, no migration introduced by the all-branch merge itself.

Final verification on the merged tree:2260Vitest/258files,36Python,135academicSQL,12Y-Sheets SQL,39audit+1audit upgrade,1practice upgrade,105native Auth/JWT/PostgREST;workspace TypeScript,production build,strict architecture/math/module boundaries,8guard tests and artifact drift PASS.0finalfailures. The restored regression cases all ran. Browser tests were not repeated:runtime source is identical to previously verifiedb40067d; do not report those prior21cases as a new browser run.

Production SQL remains authorized but technically unavailable: runtime still exposes only project URL/anon key, no administrative database connection/connector or DB TCP grant. Do not ask for authorization again or print secrets. Secure connection/hostname configuration and publishing the environment are needed; reconcile real ledger/schema before applying missing migrations. No production write, migration or Edge deployment occurred. Hosted Staging/provider/runtime checks PENDING; Vercel Python size issue deferred. GitHub API remains blocked; remote Git ancestry establishes the merge, no claim about API PR status.

The report and Git history/ls-remote establish final main SHA. All-branch merge completion is distinct from product completion:30complete locally/22partial/19missing across71. Future implementation should use new independent branches for18free-form verification,16adaptive practice,42performance and20trusted chapter scope, then the remaining approved groups. Do not redo integrated source/session/review/equivalence or earlier features.72–80 remain unapproved. Preserve historical checkpoint text below as history; its old 'unmerged' statuses are superseded by this checkpoint.

## Preserved previous checkpoints

# AI Practice equivalence checkpoint — 2026-10-31

User explicitly authorized merge, migration and further development. Normally merged previous verified remote `b8333e9596362d4d03ac9c9ad5f9dd5d2fc12a06` into **main `ed784c012a01a4522dc2cf59602545c07c615126`**, pushed and verified remotely. Merge tree equals the tested source tree. No reset/force/discard/worktree. Subsequent work is **feature/approved-practice-equivalence**, not automatically merged. Implementation commits180e6bb (server/SQL) and51d8c55 (UI); Git history/ls-remote establish the final documentation checkpoint SHA.

Read `docs/approved-specifications/PRACTICE_EQUIVALENCE.md`, its PR body and PROGRESS. Decision17 advances with private generated/indexed identity for the existing bounded integer-polynomial FIRST DERIVATIVE task. Constant, variable, language and choice order changes do not bypass full saved section history checks. Owner/section publication lock prevents concurrent-device duplicates. Explicit prior-session retraining is allowed; same-session duplicates are not. Historical attempts/scores/citations remain unchanged. No math algorithm, historical migration or unrelated feature changed. General equivalence/theoretical paraphrases and cross-section academic-definition histories remain unsupported;17 stays partial. This uses the trusted18 contract already available rather than speculative algebra parsing.

Additive0051 only, tested on a populated0050 database as well as fresh full migrations. New helper is private SECURITY INVOKER; service-only publisher/context retain existing current role/enrollment/source/engine guards. No browser key/history access. Existing worker receives bounded previous input hints and maps a safe duplicate error. Existing bilingual UI retains the session and offers explicit retry; no automatic extra provider requests or quota bypass. Three regression cases failed against0050 before the fix.

Final PASS:2259Vitest/258files (15new),36Python,134academicSQL (12new),1practice upgrade,39audit+1audit upgrade,105native local Auth/JWT/PostgREST (5new),21Chromium cases,workspace+portable-worker TS,strict architecture/math/module boundaries,8guard tests,artifact drift,production build.101focused cases are a subset. Fixed test-matcher/type-union issues; browser startup needed existing YHUB_PLAYWRIGHT_MODULE. Read report for limits. Native HTTP executes actual math artifact; mocked browser/provider is not hosted evidence. Existing warnings and Vercel Python size limitation remain deferred.

Production migration authorized but NOT performed. Runtime2026-10-31 still only has ready VITE_SUPABASE_URL/ANON_KEY, no admin SUPABASE_DB_URL, connector or database network grant; saved draft not activated. User must securely configure actual DB connection/host and publish environment, not send secrets in chat. Do not ask for migration authorization again. Once available inspect real ledger/schema before applying missing SQL; never replay all historical migrations blindly. Main0050 and previous production status unverified;0051 local-only. Its generated stored column rewrites/locks the question table: inspect real size and schedule controlled rollout. No Edge deployment; hosted Staging/provider/Deno and production role checks PENDING.

Git push works. GitHub API remains blocked by the unchanged enforced allowlist; no actual PR number is claimed. Body PRACTICE_EQUIVALENCE_PR.md; creation link only: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-equivalence . Final SHA is established by Git/ls-remote, not a self-reference in this commit.

Progress remains30complete locally/22partial/19missing/0repair (71 rows). Next independent group: free-form persistence/answer verification and additional supported operations18, adaptive16, performance42 and trusted PDF chapter mapping20. Do not redo0047/48/49/50/51 or completed earlier groups. Keep72–80 out of scope. Check latest migration numbering before adding SQL. Preserve all work.

## Preserved previous checkpoints

# AI Practice mathematical verification checkpoint — 2026-10-30

User explicitly authorized merging completed work, migrating production and continuing. Previous verified remote review commit `90484439552a37de8cc2b7e007e03a214a5468fd` was normally merged and pushed to **main `902779e7d3f3fad1a22d341ff623a5fa1f22261a`**, verified with ls-remote; merge tree equals the tested source. No force/reset/discard. New independent branch **feature/approved-practice-math-verification** starts there; do not automatically merge this subsequent group.

Read `docs/approved-specifications/PRACTICE_MATH_VERIFICATION.md`, PR body and PROGRESS. Decision18 advances with exact bounded integer polynomial FIRST DERIVATIVE MCQs. The trusted generation worker gets current engine authorization, computes through the existing DerivativeEngine/PolynomialExtractor/ASTEvaluator, and constructs both wording and answer/steps from the same structured task. No model key/prose/proof is trusted. No free-form, integral, general-equivalence or theoretical automatic grading claim. Existing source/session/review contracts and math algorithms are preserved.

Additive0050 only: private verification metadata, service-only publisher, current engine policy/grant checks, same atomic evidence/session publication, idempotency, delayed score and proof release. A human review request suspends a verified score; resolution/exclusion overrides it. Existing audit for review resolution remains. UI distinguishes engine results from AI suggestions in Arabic/English with LaTeX. Generated 30KB ESM artifact is reproducible from the existing engine; full verification includes build-practice-verifier.mjs --check. Do not edit it by hand or let it drift from source. No new external dependency, module, Python deployment change or Sheets work.

Verified:2244Vitest/257files (27new),36Python,122academicSQL (10new),39audit+1upgrade,100native local Auth/JWT/PostgREST (6new),21Chromium cases (4new math),8architecture guards,workspace/portable-worker TS,boundaries,artifact drift and production build.105focused cases are a subset. Native HTTP tests run the actual math artifact; hosted Edge/provider remains untested. Initial positive fixtures lacked math access; fixed fixture rather than policy. A grant fixture used legacy null-expiry API; fixed to existing batch contract. Read report for precise evidence/limits.

Production migration is authorized but NOT performed: current ready runtime still exposes only project URL/anon key, no SUPABASE_DB_URL or DB network binding. Saved draft is not published. User must securely add connection/actual DB host and publish environment. Do not request migration authorization again or print secrets. Once available reconcile real ledger/schema before applying missing SQL, never replay historical migrations blindly.0050 local-only;0049 production status unverified. Existing worker update needs deployment authorization; no Edge deployment occurred. Coordinate SQL/worker/UI rollout due new assessment state. Hosted Staging/provider/Deno/production-role checks PENDING. Vercel size issue deferred.

Git pushes work; GitHub API still blocked by unchanged enforced allowlist. No PR number is claimed; body ready and this is only a creation link: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-math-verification . Git history/ls-remote establish final new checkpoint SHA. Preserve all work.

Progress remains30complete locally/22partial/19missing/0repair across71;18 remains partial deliberately. Next: free-form storage/answer verification and additional explicitly supported operations under18, then adaptive16/equivalence17/performance42 and PDF chapter mapping20. Do not redo source0047/session0048/review0049 or earlier completed packages; never connect the legacy mock generator.72–80 excluded. Check latest remote numbering before any new SQL.

## Preserved previous checkpoints

# AI Practice review checkpoint — 2026-10-30

User authorized merging the completed sessions group, production migration, then continued development. Normally merged previous remote `5c07883e5b0c2a37f5b75e1166a4bf9c8b4fd84f` into **main `cc62fd4f9e247f5f221cf3b8c0b3a2f84892f12f`**, pushed and verified using ls-remote; merged tree equals tested feature tree. No reset/force push or lost files. Subsequent work is **feature/approved-practice-review**, based on that main; do not automatically merge this new group.

Read `docs/approved-specifications/PRACTICE_REVIEW.md`, PR body and PROGRESS. Decisions23/39 implemented for the existing MCQ flow: server-owned automatic recheck, explicit sharing request, scoped instructor human resolution or exclusion, honest confirmed scoring, CAS/idempotency/late-response protection, mandatory audit without answer content, bilingual math UI and paginated reviewer queue. Only current assigned course managers can review an eligible student's requested answer; no broad Admin/Owner entitlement or self-review. Current role/enrollment/source checks are authoritative. Source conflicts block protected reads. Revoked access propagates from detail panels to the enclosing session/queue. Preserve completed0047 sources/0048 sessions and all earlier groups.

New additive0049 plus authenticated `ai-practice-recheck` Edge entry reuse Tutor runtime/quotas. Historical SQL, math algorithms, Sheets and Vercel unchanged. Model agreement does not verify mathematics or create a grade; only human-resolved valid answers count in the review score. No official grade/performance42. No free-form/engine grading18 yet.

Verified: **2217 Vitest/256 files;36 Python;112 academicSQL (14new);39audit+1concurrent upgrade;94native local Auth/JWT/PostgREST (6new);17browser scenarios (4new review);8architecture guards;workspace/portable-worker TS,boundaries,production build**.78focused practice cases are a subset. Browser/provider fixtures are not hosted integration proof. Read the report for initial fixture/matcher errors and the intermediate mixed-version test run; final verification uses unchanged source. Existing PDF.js/chunk/Starlette warnings remain. Run browsers after Docker network lifecycle tests.

Production migration remains **authorized but NOT performed**, because runtime rechecked2026-10-30 has only VITE_SUPABASE_URL/ANON_KEY, no administrative SQL binding or DB network grant. Saved environment draft already requests SUPABASE_DB_URL and api.github.com; it is not activated. User must supply connection securely, allow actual database hostname and review/save/publish environment. No need to request migration authorization again; once connected, inspect actual ledger/schema and reconcile missing SQL first, never blindly replay migrations.0049 applied only in disposable tests; production0048 status unverified. New Edge is not deployed; obtain explicit Edge deployment authorization before deployment. Hosted Staging/provider/Deno/deployed-role checks remain PENDING. Vercel bundle-size issue deferred.

Git pushes work. GitHub API remains disallowed by unchanged runtime policy (prior actual GraphQL Forbidden); no new PR number is claimed. `PRACTICE_REVIEW_PR.md` is ready; this is a **creation link**, not an existing PR: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-review . Git history and ls-remote establish final branch SHA; record that previously verified SHA in a later checkpoint, never try to embed a commit's own hash.

Progress across71: **30 complete locally,22 partial,19 missing,0repair**. Local completion is not production readiness. Next independent group: supported-engine/free-form grading18, then adaptive difficulty16/equivalence17, performance42 and trusted PDF chapter mapping20.72–80 excluded. Do not redo completed packages or wire the legacy mock generator. Check current remote migration numbering before new SQL.

## Preserved previous checkpoints

# AI Practice sessions checkpoint — 2026-10-29

Remote delivery checkpoint verified with `git ls-remote`: `e2a1aa0b9016230931e72e77462d5d525fd118b0` on `feature/approved-practice-sessions` (server commit7434e3c, UI583deff). Main remains16bca9a. No PR was created: the running API network policy remains unchanged/blocked; this is a **creation link**, not an existing PR: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-sessions . This documentation-only follow-up records the previous verified SHA; Git/ls-remote establish the final commit.

User authorized merging the completed source work, production SQL migration, then continuing development. The verified source branch `dfcbc2ed54921f951ffabb9382aae88f072d6714` was normally merged and pushed to **main `16bca9af290fcd3c8c446996b2de5e5964b15cf7`**; merged tree equals the prior tested feature tree, verified remotely. No reset/force push/worktree. This subsequent implementation is on **feature/approved-practice-sessions**, based on that main; do not automatically merge it under the earlier authorization.

Read `docs/approved-specifications/PRACTICE_SESSIONS.md`, PR body and PROGRESS before continuing. Do not redo source classification0047, completion27/41 or earlier completed groups. New additive0048 and new authenticated `ai-practice-generate` Edge entry use existing Tutor runtime/RAG/quotas. Persistent owner-only sessions, manual difficulty, 1–100 target, one-question generation, rotating bounded evidence windows, private MCQ suggestions/citations, delayed practice/self-test feedback, server CAS/idempotence, local choice-only recovery and paginated history are implemented. No official grade or verified mathematical result is claimed. Historical SQL, math engines, Sheets and Vercel unchanged.

Final verification: **2185 Vitest/252 files,36 Python,8 architecture guards,workspace+portable-worker TypeScript,boundaries,production build;98 academicSQL (15new),39audit+1concurrentupgrade;88native local Auth/JWT/PostgREST (6new);4newsession+4source+5Tutor browser cases** allPASS.46focused unit cases are a subset.0finalfailures. A StrictMode initial-read race was fixed with abort/controller identity checks and a regression test. An incorrect HTTP test was changed to test the actual private schema. Browser load failures were traced to ERR_NETWORK_CHANGED from concurrent Docker network churn; final browser runs after container tests passed. Read detailed evidence/limits; no mocked provider/browser result proves real hosted integration.

Production migration remains **authorized but not executed**, blocked by absent administrative connection/ledger/network, not a new approval requirement. Runtime rechecked at end still contains only VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY; no SQL connector or administrative binding. Saved draft already declares SUPABASE_DB_URL and api.github.com but is not activated. User must securely configure connection/actual DB hostname and review/save/publish environment. Never request secrets in chat or replay old migrations blindly. Once available, reconcile real ledger/schema first. No Edge deployment was made. Hosted Staging/provider/production role checks PENDING. Vercel size issue deferred.

GitHub API remains absent from enforced runtime allowlist; prior actual PR request was GraphQL Forbidden. Do not repeat unchanged denied calls or invent a PR number. New PR body is ready; Git push works through platform proxy. Git history/ls-remote establish final delivery SHA; record the prior verified remote SHA in a later checkpoint rather than attempting self-referential commit hashes.

Progress across71: **28 complete locally,22 partial,21 missing,0repair**.19/22/38/40 complete in the implemented MCQ flow;16/17/21 advance to partial. Next independent package: engine-supported answer verification/free-form hybrid grading and authorized review18/23/39, then adaptive/equivalent-question improvements16/17 and weighted performance42. PDF chapter mapping20 still needs trusted metadata. Preserve real sessions; never wire the legacy mock quiz generator.72–80excluded. New migrations after0048 only after checking latest remote. Keep each future group independently reviewable.

## Preserved previous checkpoints

# AI Practice source scope checkpoint — 2026-10-29

Remote checkpoint verified: `04e7d59b24cb0a4395f29d694e99e5b0e8e17598` on `feature/approved-practice-sources` (SQL `29eef1e`, UI `adfe086`). Actual Draft PR creation returned `Post "https://api.github.com/graphql": Forbidden`; no PR number confirmed. Review creation link, not an existing PR: https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-practice-sources . Main independently verified at `17fc2912d36b967191c28eda29aa13e070c46ba9`. This documentation follow-up records the previous remote checkpoint; Git/ls-remote establish its final SHA.

Environment inspection distinguished draft from runtime: the saved draft already allows `api.github.com` but the current enforced runtime does not. Added only a `SUPABASE_DB_URL` runtime-variable requirement, without a suggested/secret value; the configuration tool confirmed `status: saved`, `requires_publish: true`. Preserved existing scripts, repositories, network rules and bindings. User must securely enter the administrative connection, supply/allow its database hostname, then review/save and publish the environment. Draft persistence does not apply credentials/network settings or migrate production. Retry blocked operations after the runtime actually changes; do not repeat unchanged denied API calls or claim a PR/migration succeeded.

Current branch `feature/approved-practice-sources`, based on verified main `17fc2912d36b967191c28eda29aa13e070c46ba9`. Read `docs/approved-specifications/PRACTICE_SOURCES.md` and PROGRESS. Do not redo completion27/41 or prior learning-path26.

User explicitly authorized merge, production migration and continued development. The completed27/41 branch `221cda3e38482911d92170139330a25f77485c06` was normally merged/pushed to main17fc291, verified by ls-remote; integration tree identical to tested branch. Production migrations are authorized but NOT performed: only project URL/public anonymous key exist, no administrative SQL binding/ledger or database TCP grant. Secure SUPABASE_DB_URL/hostname setup was requested asynchronously. Do not request secrets in chat or replay historical migrations without reconciling the real ledger. New0047 stays on this subsequent independent review branch.

Implemented the prerequisite source package for15/20/40: current assigned instructor selects primary/reference/lecture; one primary per section, current-role/source-version/CAS checks and audited atomic primary demotion. Student selects1–10 indexed sources, verified physical PDF pages or indexed syllabus units; bounded server-side preview with original metadata, Arabic text retrieval, current source generations and existing RLS. NewUI uses existing Tutor route, LaTeX renderer and protected opener. No model call or invented question/grade. Chat's existing single-source flow is unchanged. No PDF chapter/topic mapping is guessed. Existing material replacement recreates source identity and therefore requires explicit classification again.

New0047 only; historicalSQL/math/Sheets/Vercel unchanged. All checks PASS:2152Vitest/248files,36Python,8architecture guards,workspaceTS/boundaries/build;83academicSQL (12new);39audit+1concurrentupgrade;82native localAuth/JWT/PostgREST (5new);4new source browser+5existingTutor browser scenarios.13focused unit cases are a subset.0finalfailures. Earlier SQL variable-alias ambiguity was fixed and tested; initial browser timeout did not reproduce with diagnostic rerun. HostedStaging/production-ledger/deployment/provider validation remain PENDING. ExistingPDF.js/chunk/Starlette warnings; Vercel bundle issue deferred.

Progress24complete locally/20partial/27missing/0repair across71.15advances to partial;20/40 remain partial. Next: server-owned practice sessions and real incremental generation with per-question provenance/delayed answers (15–23/38–40), then hybrid grading/review and performance42. Reuse the trusted source contract; never accept preview text from the browser as evidence. Preserve existingTutor quotas and post-provider revalidation.72–80excluded. Check latest remote migration number before any newSQL. PR body PRACTICE_SOURCES_PR.md. Git/ls-remote establish final push; do not invent PR success or merge this new work without authorization.

## Preserved previous checkpoints

# Decisions 27/41 checkpoint — 2026-10-29

Remote delivery verified: `072f49311c4ae08e3ad497117a155398af7b0d8e` on `feature/approved-lesson-completion` (SQL `e30f896`, UI `012d655`). Actual Draft PR creation returned `Post "https://api.github.com/graphql": Forbidden`; no PR number was created/confirmed. The destination is absent from the enforced environment network allowlist. The committed PR body is ready; restore approved API access before creating it. Review-creation link (not an existing PR): https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-lesson-completion . This documentation-only follow-up records the previous verified SHA; Git/ls-remote establish the final delivery SHA. Main was independently rechecked at `00ff09f0d0fe47b89d3ea532716add0829a42454`.

Current branch `feature/approved-lesson-completion`, from verified remote main `00ff09f0d0fe47b89d3ea532716add0829a42454`. Read `docs/approved-specifications/LESSON_COMPLETION.md` and PROGRESS before resuming. Preserve this completed group; do not repeat earlier learning-path work.

The user explicitly authorized merging the latest completed work and production Supabase migration work. Decision 26's verified `b30c0a9cc80bf5104d5cd00367e94d8feb63f232` was normally merged and pushed to main `00ff09f0d0fe47b89d3ea532716add0829a42454`, verified using ls-remote. No force push. Migration work remains blocked by missing administrative SQL access and ledger, not missing user authorization: runtime exposes only project URL and anonymous key. Pending secure SUPABASE_DB_URL/network setup was requested; never ask for secrets in chat, blindly replay old SQL, or claim a production migration occurred. The new 0046 group stays on its independent review branch.

27/41 implemented: manual reversible per-topic student completion, all/any instructor-configured same-section submitted exam rules, reset to automatic, no inferred grades or opening-based completion. New additive0046 uses current role/enrollment/ownership, own-row RLS, guarded definer RPCs, CAS/advisory locking, idempotent lost-ack recovery and mandatory audit. UI reuses SyllabusPanel with bilingual responsive controls and LTR counts in RTL. No historicalSQL, math, Sheets or Vercel changes. Automatic activity support is real exam submissions; future AI Practice needs its own verified contract. Rule changes/publication affect current automatic evaluation; manual override remains explicit.

Final checks:2139Vitest/246files,36Python,8architecture guards,workspaceTS/audits/build;71academicSQL (16new),39auditSQL+1concurrentupgrade;77real localAuth/JWT/PostgREST;4fixtureChromium PASS.51focusedVitest are a subset.0finalfailures. HostedStaging, productionledger/deployment/role smoke tests remain PENDING. ExistingPDF.js/Vitechunk/Starlette warnings; VercelPythonissue deferred. Full evidence and earlier corrected test failures are in LESSON_COMPLETION.md.

Progress24complete/19partial/28missing/0repair across71 (local implementation, not production readiness). Next independent group:AI Practice15–23/38–40, thenperformance42. Recommendations72–80excluded. New migrations after0046 only after checking remote. Do not automatically merge new work. PR body:LESSON_COMPLETION_PR.md. GitHub API has been policy-restricted; report an actual creation result only. Git history/ls-remote establish the newest verified delivery SHA.

## Preserved previous checkpoints

# Decision26 checkpoint — 2026-10-28

Remote checkpoint verified with `git ls-remote`: `656d464f41664bd895c984c9c95825c1a28a1a60` (implementation `97e075f`). The actual Draft PR creation returned `Post "https://api.github.com/graphql": Forbidden`; no new PR number is confirmed. This follow-up documentation commit records the previous verified SHA. Git/ls-remote establish its final SHA. Review creation link (not an existing PR): https://github.com/myazeed358-del/Y-hub/pull/new/feature/approved-learning-path

Branch `feature/approved-learning-path`, based on remote main `7e57e9abb2015a0ba20936770dc12fb0ee7c54ef`. Decision24 was externally merged through PR44, including prior verified `2bd325762c4e551c53df2d4b10cbbf27ccc54b83`; do not recreate its PR or redo it. Read `docs/approved-specifications/LEARNING_PATH.md` and PROGRESS.

Decision26 implemented: existing legacy-home/legacy-course compose the public syllabus panel, bounded real section directory and current syllabus RPC. Student active enrollment/publishing and staff scope are enforced by existing database policies, verified over native local HTTP. Same-title sections remain separate by UUID. Opening topics writes no completion or grade. Fake37%, fixed learner/session, fabricated milestones and reference completion badges removed; independent fuzzy articles, routes, lab/quiz and mathematical algorithms preserved. No newSQL or production actions. Read-only reload denial hides stale syllabus; editor drafts are retained.

Verified2127Vitest/244files,36Python,8architecture guards,workspaceTS/audits/build;55academicSQL/RLS tests;74real localAuth/JWT/PostgREST tests;4fixtureChromium scenarios.68focused tests are a subset. HostedStaging/production-ledger verification PENDING. VercelPythonbundle issue remains deferred; existingPDF.js/chunk/Starlette warnings unchanged.

Progress22complete/19partial/30missing/0repair across71. This completes26 only, not27/41 or42. Next independent group: manual reversible completion and verified activities/instructor conditions27/41, thenAI Practice15–23/38–40 andperformance42. Start new migration numbering after0045 (check remote first). Never implement72–80 without separate authorization. Keep new work on independent review branches, no automatic main merge. Git/ls-remote establish final checkpoint; PR body LEARNING_PATH_PR.md.

## Preserved previous checkpoints

# Decision24 checkpoint — 2026-10-28

Remote implementation checkpoint verified with `git ls-remote`: `5f69031c33163307a70076a47b1e00531c345ac5` (SQL commit `dab015a`, UI/docs commit `5f69031`). Draft PR creation was actually attempted with the committed body and returned `Post "https://api.github.com/graphql": Forbidden`; no PR was created or confirmed. This documentation commit records the previous verified SHA; Git/ls-remote establish the final one. Main remains `79f0bdf3ee928db0055c52e8e4be7b304cf2458d`.

Branch `feature/approved-audit-person-search` from verified remote main `79f0bdf3ee928db0055c52e8e4be7b304cf2458d`. Main already contains the completed groups authorized for consolidation; do not merge this subsequent package automatically. Read `docs/approved-specifications/AUDIT_PERSON_SEARCH.md` and PROGRESS before resuming.

Decision24 implemented: scoped actor/affected/either search, suggestions, exact authorized count, localized names/nine-digit numbers and immutable companions in additive0045. Invoker RPCs inherit audit-event RLS; no widening to Student/Instructor (decision69 remains later). Required identity capture failure rolls back domain/event. Migration drains old trigger invocations with audited-table locks before replacement/backfill; real concurrent upgrade test passes. Legacy lookups are labelled and unavailable names/relationships are not invented. No historicalSQL/math/Sheets/Vercel modifications or production actions.

Verified2111Vitest/242files,36Python,8architecture guards,workspaceTS/audits/build;192PostgreSQL tests plus14legacyRLS assertions/immutable-number checks;70real localAuth/JWT/PostgREST tests;2fixtureChromium scenarios. Focused27Vitest/5HTTP reruns are subsets. HostedStaging, representative-load/backfill time and production-ledger verification remain PENDING. ExistingPDF.js/Vitechunk/Starlette warnings remain; VercelPythonissue deferred.

Progress:21complete,19partial,30missing,1repair across71;72–80excluded. Next independent group:26 legacy syllabus wiring, then27/41 server-enforced lesson completion, then the existing ordered plan. Do not restart the completed packages. PR API returned GraphQLForbidden; attempted elevated retry was cancelled, no PR number confirmed. Body is AUDIT_PERSON_SEARCH_PR.md; Git/ls-remote establish the final pushed checkpoint. Preserve all work and keep new features on independent review branches.

## Preserved previous checkpoints

# Authorized consolidation checkpoint — 2026-10-27

The user explicitly authorized merging completed work into main, then continuing development. Integration branch `integration/approved-work-20261027` is based on main `2bf1182d723c944562fce2ba93f813b1d8031ef8` (attendance reports already merged through PR40). It merges approved-engine-grants, approved-context-breadcrumbs, approved-bilingual-profiles, and the reviewed comment-only branch. No force push or production SQL/deployment is authorized. Read `docs/approved-specifications/MERGE_2026-10-27.md`.

Combined verification:2101Vitest/241files,36Python,8architecture guards,workspaceTS/audits/build,178SQL tests +14legacyRLS assertions,65actual localAuth/HTTP tests,12fixture browser cases PASS. Staging remains pending. Old phase3/API branches with superseded contracts must not reintroduce historical0031/0032 migrations. Preserve them as history.

Next: verify remote main contains this checkpoint, then implement decision24 on `feature/approved-audit-person-search` from that main. Completed decisions20/71; remaining priorities are unchanged. This merge authorization covers completed work; keep subsequent new features on independent review branches unless the user authorizes their merge. Do not repeat completed groups or apply SQL to production. Git/ls-remote establish final checkpoint SHA.

## Preserved previous checkpoints

# Approved decision25 — bilingual profiles verified (2026-10-26)

Current branch `feature/approved-bilingual-profiles`, independent from latest verified main `06cabec3b1fee1b5cfe6a9457d9dd914a3398155`. Implementation commits `62dc27a` (SQL/tests) and `1ccca7a` (UI/tests). Previous remote-verified checkpoint `f3f31c253e2fae043c66dd2c41def87d8b9c8577`; this delivery-note commit follows it and Git/ls-remote establish the final SHA. Draft PR creation actually returned `Post "https://api.github.com/graphql": Forbidden`; no PR number confirmed. Read `docs/approved-specifications/BILINGUAL_PROFILES.md` and `PROGRESS.md`; do not restart the earlier completed groups. Decision25 complete locally; cumulative20complete/20partial/30missing/1repair across71.72–80excluded.

New0044 adds required Arabic/English names for future signup and a locked, self-only, idempotent missing-name completion RPC. Legacy full_name/user_number/roles remain unchanged. Stored names cannot be replaced via completion; Auth metadata updates do not overwrite profiles. API conflict is PT409: actual HTTP tests proved40001 triggers unwanted PostgREST retries. No historicalSQL,math implementation,Sheets implementation or Vercel changes.

Verification:2048Vitest/237files,36Python,8guard tests,workspaceTS/audits/build,165directSQL tests +14historicalRLS assertions,58actual localGoTrue/JWT/PostgREST tests,3fixture browser scenarios PASS. Combined0042+0043+0044 snapshot58SQL PASS; no Git merge.39focused tests and reruns are subsets. See report for superseded failures and exact limits. CoordinatedSQL/client rollout required:old signup clients without both names will be rejected. Hosted Staging/SMTP/provider validation remains PENDING; no production write/deploy/migration or main merge.

Previous remote-verified branches: attendance reports `4456949caaf346f2b43e35c5da5e5555f308def0`, engine grants `6ffa7961eac416d3efc8c9281fa2a2d8e25a8c5c`, breadcrumbs `a47474ad27d5f96d44dea820b590fcbea407922b`. Their implementations are not included here; cumulative documents only. Next priority1:decision24 scoped audit actor/affected-person search, suggestions/counts and9digitnumbers, then priorities2–6 from the table. Do not conflate legacy names in old roster RPCs with new live translation support; those consumers safely retain full_name fallback until updated. GitHub API was restricted in previous groups; create Draft PR with BILINGUAL_PROFILES_PR.md if available and never invent a PR or merge.

## Preserved earlier checkpoint

# Approved decision32 — contextual navigation verified (2026-10-26)

Current branch `feature/approved-context-breadcrumbs` from latest verified main `06cabec3b1fee1b5cfe6a9457d9dd914a3398155`. Implementation commit `03674bd`; previous remote-verified documentation checkpoint `1c354d9a43827fa7716ab3747ce69c28121b108e`. The following delivery note records it; Git/ls-remote establishes the final SHA. Draft PR creation returned `Post "https://api.github.com/graphql": Forbidden`; no PR number confirmed. Read `docs/approved-specifications/CONTEXT_BREADCRUMBS.md` and `PROGRESS.md`. Decision32 complete;19complete/20partial/31missing/1repair cumulatively across main and three independent review branches. Do not restart completed attendance/grant work or claim all71 complete.72–80 remain excluded.

Preserved and remote-verified:attendance reports `4456949caaf346f2b43e35c5da5e5555f308def0`, engine grants `6ffa7961eac416d3efc8c9281fa2a2d8e25a8c5c`. Their implementation is not included here, only their reports/table evidence. Main externally merged PR37/38; no agent merge.

This package: contextual guarded APIv2 ancestor discovery, known core parent links, roots hidden, bilingual responsive accessible breadcrumb and retained page title. No SQL or backend changes.2049Vitest/236files,36Python,8guard tests,workspaceTS/audits/build,4fixture browser scenarios PASS.291focused tests are a subset. Hosted Staging remains PENDING; no production writes/migration/deploy/main merge. Vercel issue deferred.

Next priority1:decisions25 (Arabic/English profile names, signup and old-profile completion with SQL enforcement) and24 (scoped actor/affected-person audit search and9digitnumbers). Their current full_name-only implementation has been inspected but NOT changed. Reserve new SQL numbering after independent0042/0043; do not edit historical migrations. Then follow the cumulative table dependencies. GitHub GraphQL API is policy-restricted; create Draft PR using the committed description when access permits, never invent a PR number.

## Preserved earlier checkpoint

# Approved specifications — engine grant workflows (2026-10-25)

Current branch: `feature/approved-engine-grants`, from main `06cabec3b1fee1b5cfe6a9457d9dd914a3398155`. Read `docs/approved-specifications/ENGINE_GRANTS.md` and `PROGRESS.md` before resuming. Decisions11–14/34 implemented; do not recreate the old grants page or repeat completed attendance work.

Independent attendance-report branch is verified on remote at `4456949caaf346f2b43e35c5da5e5555f308def0`, contains0042, and is not merged by this task. Its reports/screenshots are copied for continuity only. This grant branch contains0043 (independent of0042): scoped directory/history, atomic batch grant, real nullable enrollment lifetime, trusted revocation causes and compatible legacy API. Parent-before-child revoke locking is tested with concurrent assignment. Existing algorithms, Quick Access and student numbers remain unchanged.

Verified2036 Vitest/236files,24 targeted subset,36 Python,8 architecture guards,workspace TS/audits/build;52 SQL university tests;57 real local Auth/JWT/PostgREST tests;3 fixture-backed Chromium scenarios. Combined SQL0042+0043 snapshot:58 university +44 academic tests pass. The71-row table is cumulative:18 complete,20 partial,31 missing,2 need repair; not production readiness. Hosted Staging/load/production ledger remain PENDING. No production migration, Edge deploy or main merge performed.72–80 remain unauthorized.

Previous verified remote group is attendance4456949 above; Grant implementation/docs verified on remote at `13104c11cd1efb17533ec4070acc47c10c02fc12`. The following documentation commit records it; Git/ls-remote establishes the latest checkpoint. Git push works, GitHub GraphQL PR API has repeatedly returned Forbidden; do not invent a PR. Body: ENGINE_GRANTS_PR.md. Next: priority1 decisions25/24/32, then learning/practice and subsequent dependencies. Keep independent branches;0044 is the next migration number unless remote changes first.

## Preserved earlier checkpoint

# Approved specifications — attendance reports checkpoint (2026-10-25)

Current branch: `feature/approved-attendance-reports`, from main `06cabec3b1fee1b5cfe6a9457d9dd914a3398155`. PR37/38 were merged externally since the preceding checkpoint; do not repeat them or create replacement PRs. Read `docs/approved-specifications/ATTENDANCE_REPORTS.md` and `PROGRESS.md`.

Implemented decisions7/33: six role-scoped tabs, server-filtered statistics/trend, Excel/native print-to-PDF plus preserved CSV, safe bounded consistent exports. New0042 only. Verified2046 Vitest/237files,36 Python,8 architecture guards,workspace TS/audits/build,51 university SQL tests,56 real local Auth/HTTP cases,2 Chromium fixture scenarios and generated PDF text. Initial six SQL tests failed before the RPC; they pass after it. Old HTTP excused-write expectation updated to prove its rejection under approved0040, retaining audit rollback checks.

Previous verified remote checkpoint before this group: academic `b02d32016d6943153db470fd89fb2126cf8964c0` (now merged through PR38). Git and ls-remote establish this group's final SHA. Progress now13 complete,23 partial,33 missing,2 need repair. Staging/load/provider/production ledger remain PENDING; no production migration, deploy or main merge performed. PR body: ATTENDANCE_REPORTS_PR.md. Verified this group on remote at `0294fd93f9ba6915996ef3611240ec211c6684ed`. Draft PR creation returned GraphQL Forbidden again; no PR number confirmed. The following documentation checkpoint records that SHA; never invent review creation.

Next independent group: engine grants/search/student numbers11–14/34, then24/25/32. Preserve Quick Access and algorithms, no72–80 implementation. Keep this group separate from subsequent branches and reserve0042; next migration number0043 unless remote changes first.

## Historical checkpoints (preserved)

# Approved specifications — academic integration checkpoint (2026-10-25)

Current branch: `feature/approved-academic-integration`, based on verified latest main `b41b44875d9febc531a16c1eaa1e1f343593cc3a`. Read `docs/approved-specifications/ACADEMIC_INTEGRATION.md` and `PROGRESS.md` first. Do not restart Tutor/Y-Sheets or historical phases below.

Previous verified remote checkpoint: `5941f4b640e98c8d298dae48c628062579d5cae4` (implementation). The following documentation commit records it; Git/ls-remote establishes the latest SHA. Decision1 completed; missing Phase3 academic contracts reconciled in new0041 without historical SQL or Y-Sheets function changes. The71-row table is cumulative across independent, unmerged review branches:11 complete,24 partial,34 missing,2 need repair.72–80 not authorized or implemented.

Preserved attendance branch `feature/approved-attendance-lifecycle` at `3c718931810ce8dbbcb4504e08001a1b967610c8` contains0040 and prior completed attendance work; this branch is based directly on main and does not include0040. Its historical report is copied only for continuity. Do not mistake composite progress for one branch's contents or production deployment.

Verification:2018 Vitest/234files;146 targeted subset after final Arabic accessibility edits;36 Python;8 architectural guards;workspace TS/audits/build;44 isolated academic SQL;48 actual local GoTrue JWT/PostgREST/SQL tests;3 fixture-backed Chromium scenarios. Combined SQL snapshot0040+0041:44 academic +45 university tests PASS. Local student-number immutability assertion passed. No production write/migration/deploy/main merge. Hosted Staging, real Storage/Edge/provider integration remain PENDING. Known Vercel Python issue remains deferred.

Git push works; Draft PR creation currently returns GitHub GraphQL Forbidden. No PR number is confirmed; body ready in `docs/approved-specifications/ACADEMIC_PR.md`. Complete review creation when API access is available; never invent a PR. Next implementation priorities:attendance reports/tabs7/33, grants/search/numbers11–14/34, then24/25/32. Review both branches and reconcile AttendancePage changes before any user-approved merge; do not reapply old0032 over0037.

## Historical checkpoints (preserved)

# AI Tutor math/Arabic follow-up — verified locally (2026-10-24)

Current branch remains `feature/ai-tutor-rag`. Read `docs/ai-tutor/MATH_ARABIC.md`; do not repeat Phase 1. Implementation pushed and verified by `git ls-remote`: `64a3b8d7899cefb3e2d9735079fe3cfd6178077f`. The following delivery-note commit records that previous verified checkpoint; Git/ls-remote establishes the final documentation SHA. Added robust delimiter handling, scoped LTR math/RTL prose, language selection, step-by-step/JSON-escaping prompt, and new 0039 Arabic retrieval normalization. RAG/citations/permissions/math engines preserved.

Verification:1994 Vitest/229 files (99 Tutor),36 Python,8 architecture guards,workspace TS/audits/build,Edge Deno checks,20 native local Tutor Auth/SQL cases and5 Chromium scenarios PASS. Browser/Arabic model responses use controlled fixtures; actual provider/hosted deployment remain PENDING. No production migration/Edge deploy or main merge authorized/performed. Implementation delivery is complete. Next: approved isolated hosted/provider validation and deployment review; do not repeat implementation or create a duplicate Tutor. See the detailed report and screenshots. Prior Phase 1 checkpoints below remain historical.

# AI Tutor Phase 1 — local implementation verified (2026-10-24)

Current branch: `feature/ai-tutor-rag`, based on latest verified main `0405670e41624905c9829667fbf3927485286e8c`. Preserve all previous Y-Sheets/university work. Read `docs/ai-tutor/PHASE1.md` and `VERIFICATION.md`; do not resume the historical tasks below.

Implemented server-owned per-section PDF/syllabus indexing, RLS, source-generation invalidation, trusted citations, optional semantic plus text retrieval, current-role/enrollment checks, quota/concurrency bounds and the existing Tutor UI. New 0038 only; no production SQL, Edge deployment or main merge. Phase 2/3 not started. Final local results:1963 Vitest/227 files (68 Tutor),36 Python,8 architecture guards,all workspace TS/audits/build;18 native local Auth/HTTP/database cases plus134 existing SQL cases;4 real PDF Deno tests;3 Chromium scenarios. See verification for exact scopes and pending hosted/provider evidence.

Previous verified remote checkpoint: `ff378cf7f975af337dcea8256e3435689c797b5f` on `feature/ai-tutor-rag`; code commit `a95dcd9`. The final documentation-only delivery commit follows it; Git/ls-remote establish its SHA. Push succeeded. Actual Draft PR creation returned GraphQL Forbidden: no PR exists from this attempt. Next: restore approved GitHub API access and create the Draft PR with docs/ai-tutor/PR_DESCRIPTION.md, then authorized isolated hosted deployment/provider validation. Never invent a PR or treat mock provider/browser tests as live Supabase/LLM connectivity. No production or main action is authorized for this task. Supabase ledger and real Groq/embeddings/Storage/Edge integration remain PENDING.

## Prior checkpoints (preserved)

# Y-Sheets PR #35 — final local review complete (2026-10-24)

Current branch: `feature/y-sheets-ui-refresh`. Read `docs/y-sheets/FINAL_UI_REVIEW.md` before continuing; do not restart historical university work below. Latest main `80fab4b8a026f508f63bdbcc7edb09da0cf6a622` was safely merged in `22e7ed3`. Previous verified remote checkpoint: `251b44b58711fd653725aaa3d97595f0bf96637e`, matched by both branch and PR #35 head after the push (original head `ba5c4a3fe5dbda867996fc0653f53dbd76e76bd9`). Git history and `ls-remote` establish the final delivery-note commit.

Fixed proven clipboard data loss, stale file search, Ribbon/import accessibility and state, filter toggle, duplicate SVG IDs, dark CSS and vacuous CSS tests. New scoped 0037 fixes PostgREST retries of terminal workbook conflicts; no production application. Final results: 1899 Vitest /219 files (139 focused),36 Python,8 architecture guards,all workspace TS/audits/build,10 PostgreSQL +14 historical assertions,5 native local Auth/HTTP tests,16 fullscreen browser combinations,4 complete file workflows and editor/Excel worker PASS.

Branch/PR push is complete and verified. Next: complete PR #35 description/readiness/required-check review and authorized merge when GitHub API access is restored. The user explicitly authorized merge for this task only, but do not bypass checks/protection or directly push main. API requests return Forbidden; public page shows Draft. Required new 0037 is local-only: no privileged connection/ledger access or isolated hosted test accounts are configured. Preserve production data; do not replay 0023/0024 or push unrelated migrations. Hosted tests, migration and merge remain pending. Full evidence, changed files and proposed PR body are in docs/y-sheets. Historical instructions below are superseded.

## Earlier checkpoints (preserved)

# University features — grant UI follow-up verified (2026-10-23)

Current branch feature/exceptional-engine-access fixes initial directory retry and adds server-paged grant history; four added regressions. Full verification:1869 Vitest/214 files,36 Python,eight architecture guards,workspace TypeScript/audits/build PASS. Previous verified remote SHA:db0ae2d7b57efee2ed85621d8a3e9f2488abda02; Git/ls-remote establishes the new commit.

All five requested university features are already implemented and pushed on their focused branches. Do NOT repeat the historical NEXT instructions below. Next: update the pinned engine UI overlay on test/university-integration, rerun final combined verification, document full dependency audit and final branch hashes, push integration evidence and attempt Draft PR delivery. GitHub API is blocked by proxy403 while Git push works. Hosted staging/live media deployment remain PENDING; no production writes or main merge.

## Historical checkpoints

# University features — phase 1 verified (2026-10-22)

Current task is the university feature request, not a repeat of Phase 3. Read `docs/university/ENGINE_ACCESS.md`. Branch `feature/exceptional-engine-access` independently based on verified main `8a5dde1b20f26161e7e26b8b0bf71ecd1097f136`; Phase 3 heads remain preserved and unmerged. New 0033 + grant UI/API/backend guards complete. Full phase verification: 1865 Vitest /214 files, 36 Python, 102 PostgreSQL, eight architecture guards, two export tests, all TS/audits/build PASS. Git/remote establishes newest checkpoint. No production operations/main merge.

NEXT: create `feature/student-quick-access` from this verified feature branch (explicit dependency on server module policies), enhance the EXISTING StudentDashboardSidebar card with account preferences/CAS/0–3 tools and sync. Then implement Y-Attendance, Online Lectures and Owner labels on focused branches; full tests after each phase. Continue automatically, do not stop at this checkpoint. Do not repeat completed Phase 3 or grant functionality. GitHub API still previously blocked; Git push works. Hosted staging unavailable; mark pending. Vercel Python size issue remains deferred.

# University features — Owner labels verified (2026-10-23)

Independent `feature/owner-display-name` from main8a5dde1; display-only Owner labels preserve internal super_admin.1855 Vitest/211 files,29 Python,91 PostgreSQL,workspace TS,audits/build PASS. Previous verified remote online branch09168c2f0229e27952180be33a0d5cf47a0789e9; attendancec1a4bd2; Quick Accessf862ae29; enginedb0ae2d. NEXT: combined Phase3+university export/native Auth integration, no main merge. Prepared HTTP additions in /tmp/university-http-additions.py; preserve/review. Continue automatically. PR API Forbidden; branch pushes verified. Production/staging/media pending. Older NEXT below superseded.

# Phase 2 — final verified checkpoint (2026-10-20)

Implementation is complete locally; see `docs/phase2/FINAL_REPORT.md` and `CHANGED_FILES.md`. Do not restart completed work. Current branch `feature/syllabus-academic-permissions` is stacked on B `99852b5f006a94b0f021619bc6ad2c622f96f56b`; A is independent at `39dd464dc67b29ccf5b03eca5651213cd93ca13e`. Previous verified remote C checkpoint: `61236700cca3dcb7d9d8d1705e363556327bf2be`. The final commit adds the proven demoted-owner question/result read-policy fix in new 0028, its regression and final evidence; use Git/ls-remote for the newest hash.

Combined A+C source verification passed: **1855 Vitest /211 files, 29 Python, eight boundary guard tests, all workspace TypeScript, architecture/math/module audits and production build**, both Chromium scripts including 16 fullscreen geometry cases. The subsequent change is SQL-only: **91 PostgreSQL tests** freshly passed (30 academic +26 audit +16 exams +9 course deletion +10 Y-Sheets), plus historical SQL assertions. Before the final fix the new regression exposed one answer-key row and one other-student result after owner demotion; both are now hidden while legitimate reads remain.

Next exact step: complete blocked Draft PR delivery when GitHub API access is available, then isolated Supabase staging/release review. Three Draft PR creation attempts returned GraphQL Forbidden; **no new PRs were created**. Native Git push/remote verification works. Desired bases: A/B → main, C → academic branch. Main remains `b86dc4266c7a24209b4638c10e529415f82666a3`. No production writes/migrations, automatic merge, historical migration/math/dependency changes or relaxed checks. Production 0025/0026 ledger UNKNOWN; staging and CI/Vercel PENDING; not production-ready. Existing old instructions below are historical.

# Phase 2 — fullscreen application shell

Branch `feature/fullscreen-application-shell`, based on main `b86dc42` after PRs #19–#22. Implementation and local verification complete; see `docs/phase2/FULLSCREEN.md`. Preserve this independent branch while academic work starts from main. No production migration or automatic merge. Staging PENDING. Git history/ls-remote establish the final pushed checkpoint. Older instructions below are historical.

# Phase 2 — academic model checkpoint

Independent branch `feature/academic-course-sections` from main `b86dc42`. 0027 and compatibility/RLS tests complete; see `docs/phase2/ACADEMIC_MODEL.md`. Fullscreen is separately pushed at `39dd464dc67b29ccf5b03eca5651213cd93ca13e`. Next: dependent syllabus/permissions branch, without automatic merge. Production writes forbidden; staging PENDING. Older instructions below are historical.

## Current focused work: Phase 1 production safety

Independent exam, course deletion and dependency security branches preserve the existing Plug-and-Play/math boundaries. Y-Sheets PR #18 was already merged and has been reverified with additional role-isolation SQL coverage. Full verification evidence, branch checkpoints, unresolved dependency/deployment findings and staging PENDING gates are in `docs/production-safety/FINAL_REPORT.md`. No production migration or automatic merge was performed. The older completed architectural-refactoring history below is retained, not restarted.

# DELETE result follow-up

1674 Vitest tests / 186 files (76.27s), 29 Python tests (1.271s), 26 isolated PostgreSQL tests (26.578s) plus immutable user-number SQL checks, eight boundary-check tests, workspace TypeScript, all architecture audits and production build (44.12s) passed. Both complete scripts exited 0; no failed/skipped tests in final runs.

Exam/question handlers require the actual returned deleted ID. No migration changes; existing Draft PR #16 only. Deployment failure for 3c205833 is confirmed but its logs are inaccessible. See `docs/audit-log/DELETE_RESULT_REVIEW.md`.

## Previous checkpoint

# PR #16 security follow-up — current checkpoint

Resumed `feature/central-audit-log` from verified local/remote/PR head `08ee5375dee6db0d8de785d499a4cd0dab609716`. Four focused corrections: role-revocation authorization for child content, event coverage for identity/time mutations, free-text value redaction, and database-error handling for exam/question deletion. Nine additional SQL cases passed (25 total plus user-number SQL checks); six frontend cases added. Full verification after handler changes passed: 1670 Vitest tests / 186 files, 29 Python tests, eight boundary-check tests, workspace TypeScript, architectural audits and production build. Review findings, negative controls and staging gate: `docs/audit-log/SECURITY_REVIEW.md`.

PR #16 already exists; prior documentation about creating a PR is historical. Do not create another PR or merge. API access remains Forbidden; use branch push to update code and retry only PR #16 metadata editing when access is available.

## Historical initial implementation progress

# Central audit log — current feature task

Started from main `9057222` on `feature/central-audit-log`. Prior architecture classification is already merged. Added transactional database audit/notification-intent stores, actor locks, privacy allowlists, read isolation and a bounded search RPC; migration 0022 does not alter historical migrations. Added real disposable PostgreSQL tests (16 passed, plus user-number SQL regression) and the API-2 audit UI (103 focused tests passed). Full checks passed: 185 Vitest files / 1664 tests, 29 Python tests, eight architecture-check tests, complete workspace TypeScript, architecture audits and production build. Database and UI packages pushed; final implementation remotely verified at `79cb47badef2e88be072f9740f3a58fc85dd470f`. A final documentation checkpoint records that evidence. Draft PR creation was attempted and blocked by `Forbidden` from GitHub GraphQL; no PR was created. Prepared description and retry command are in `docs/audit-log/`. See `docs/audit-log/ARCHITECTURE.md`.

## Historical architecture progress

# Refactor progress

## Focused classification update — PR #15

Implementation: API-2 module kinds/categories and explicit sidebar destinations; engine-only catalog/search/tooltip metadata; generic navigation/dashboard contributions retained. Seven existing engines, including Fuzzy Logic Lab, retain their routes, labels, icons, ordering and access policies. The disabled discovery example is now explicitly an application. Four test-only fixture types demonstrate glob discovery and host integration; no new product is introduced.

Final verification: the recovered full run and fresh resumed run both passed. Latest: **183 Vitest files / 1645 tests** (73.40s), **29 Python tests** (0.898s), **eight boundary-check tests**, root and all three artifact TypeScript checks, three architecture audits, production build (42.49s), and git diff --check. Existing compatibility tests and 23 added classification/integration cases passed. No detected regressions or reported test skips. Source changes are confined to module contracts/manifests, their consumers, two new section translations and tests. The known Vercel Python bundle-size limit is outside scope and was not investigated.

Existing branch and PR #15 head were both confirmed at `c7a2f1fa59ceba53a70cf4b00125aad590259edb` before edits. Verified source commit `fb41c56310947cf3092339c0458d2623af2d6de1` was pushed; both remote branch and PR #15 head matched it. A documentation-only checkpoint follows to record that evidence. Keep PR #15 Draft; do not create another PR or merge main. The API cannot independently report Draft state under the current policy; no action in this task marks it ready.

## Completed implementation packages

- Baseline/audit and recovery instructions: preserved existing feature separation, math ports, algorithms and compatibility facades. See ARCHITECTURE_AUDIT.md and TEST_BASELINE.md.
- Reused all three engine-navigation-catalog commits with original authorship; 33 focused tests and app typecheck passed.
- Added automatic metadata discovery, strict validation, dependency quarantine, shared role/major/grant policy, lazy guarded routing and sidebar contributions. The disabled example proves discovery through the actual router/navigation without central registration edits.
- Finished the interrupted dashboard package: dashboard contributions preserve labels/icons/layout; instructor search follows access policy; typed repositories propagate failures and stale dashboard loads are ignored. Pushed/verified at 0bcdbb584dc08f5e07df1b97b3f968864adad8a3.
- Added compiler-resolved module/public-feature boundary enforcement, static runtime-cycle detection and eight seeded guard tests. Pushed/verified at 0f5d2c6e6c368131f72050b33a63440ed6b72e67.
- Removed 58 conclusively unused application scaffold files and 39 unused direct dependency declarations; pushed/verified at af474161638071da0de2ecb7bff54db8db148956. Exact paths, reference evidence and retained contracts are in CODEBASE_CLEANUP_REPORT.md.
- Full final verification passed: 182 Vitest files / 1622 tests, 29 Python tests, eight guard tests, workspace typechecks, production build and all architecture audits. No tests removed; no detected regression within tested coverage.

## Phase status

| Phase | Status | Evidence / limitation |
|---|---|---|
| Audit and baseline | Complete | Recorded baseline and preserved prior work |
| Architectural separation | Complete for this implementation scope | Existing feature/repository boundaries retained, dashboard error/type boundary improved, automated guards added; AuthContext remains a documented combined lifecycle/adapter |
| Plug-and-Play | Complete for trusted build-time source modules | Discovery, routing, sidebar/dashboard, access, dependencies, lazy loading, failure isolation and demonstration tested; no external runtime installer |
| Mathematical architecture | Preserved and verified locally | Ports/algorithms unchanged, TS/Python regression coverage passed |
| Course/user/database architecture | Partial external validation | Local contracts/regressions pass; signed-in RLS/production deployment not validated |
| Cleanup | Complete for verified batch | 58 deleted paths and 39 direct declarations documented; uncertain public APIs retained |
| Engineering checks | Complete | Compiler and existing guards in repeatable verification command |
| Final verification | Complete locally | See FINAL_VERIFICATION.md for actual results and limits |
| Git review | Existing PR #15 | Branch and PR head verified through Git transport; API access is unnecessary for the requested branch update |

## Remaining work

1. Review existing Draft PR #15. The focused classification implementation is complete and secured remotely; never create a replacement PR, mark it ready or merge automatically.
2. In an authorized test environment, validate signed-in roles, course ownership/enrollment and RLS with test identities. Do not use production writes or request a frontend service-role key.
3. Separate follow-up debt: heavy Plotly/PDF/math chunks, dependency deprecations, optional AuthContext extraction, alternate Python protocol deployment/hardening and real-browser workflow/visual verification.

No production-readiness or percentage-completion claim follows from local passing tests. Supabase configuration, migrations, student IDs, themes and mathematical algorithms remain unchanged.

---

## Historical checkpoint — PR #31 Quick Access

# University features — Quick Access verified (2026-10-22)

Current branch `feature/student-quick-access` is stacked on engine-access db0ae2d7b57efee2ed85621d8a3e9f2488abda02 (previous verified remote). Existing card enhanced; see docs/university/QUICK_ACCESS.md. 1872 Vitest/215 files,36 Python,107 PostgreSQL,workspace TS,audits/build PASS. Next implement attendance, online lectures, Owner labels and combined integration; continue automatically. No main merge or production writes. Git establishes newest checkpoint. Older NEXT below is superseded.
