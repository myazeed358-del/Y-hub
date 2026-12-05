# Recording retry coordination — 2026-12-04

Decision61 advances from missing to partial. New migration20261204124855 adds service-only source recoverability verification, bounded due-job claims and fenced completion receipts to the existing private catalog. It does not start a worker, verify video bytes itself or schedule a production job.

A trusted future ingest/processor must verify that source data can be recovered before calling verify_recording_retry. Initial failures have no automatic retry eligibility until this assertion is recorded. The first retry becomes due after1 minute. Failed recoverable attempts wait5 and15 minutes, with at most3 total attempts. Each claim has a random token, loaded revision and10-minute lease; concurrent workers use row locks with SKIP LOCKED. Abandoned leases consume the attempt budget. After the final abandoned lease is reconciled, state becomes failed and intervention is required. These timings are bounded implementation defaults, not newly approved product requirements.

Completion rejects expired/replaced/replayed receipts, deleted or expired recordings, and missing academic context. Trash/restore revision changes invalidate an old worker's receipt. The original completion RPC cannot bypass a verified retry workflow. Browser roles cannot verify, claim or complete jobs. Every transition has atomic SYSTEM audit evidence, without exposing tokens or provider errors in the browser catalog. Ready state remains a trusted processor assertion, not proof that this task produced a video file.

The catalog exposes attempt count, earliest retry time and an explicit intervention message. Pending means awaiting a worker, not a claim that a scheduler is running. Default sharing and original expiry are preserved. Expired/deleted records do not enter retry claims. The application does not offer an unlimited reset button or silently retry unrecoverable data.

Remaining: provider/source verification, actual media processing adapter, operational scheduling, provider idempotency/cancellation and a scoped manual intervention workflow. Leases fence database publication; they cannot stop an already-running external processor. Future adapters must enforce provider-side idempotency and avoid concurrent duplicate outputs. No recording46 or media delivery64 implementation is claimed.

The new migration follows the catalog and trash migrations; old migration files are unchanged. Fresh read-only Supabase inventory on2026-12-04 still has64 entries; catalog, trash and retry migrations are absent. Do not replay registered logical migrations with differing local timestamps. No production write/deployment/repair was performed. Local PostgreSQL16 remains different from production17.11.

PR49 remained open on main8ccd41f; its previous head495ec42 failed Vercel, with no verified build cause. Other account-wide Codex sessions remain unavailable. This work preserves the existing branch and requires fresh checks before any merge.

Validation encountered local disk exhaustion when overlapping PostgreSQL fixtures copied Docker layers. Only disposable test volumes created in this batch were removed; project data and earlier volumes were preserved. The university harness now removes its own anonymous database volume together with its uniquely named test container. A nullable pre-verification status was also made an explicit false boolean; final recording tests cover that contract. Final validation results follow in the checkpoint.


Implementation `7e113a4` on existing [PR49](https://github.com/myazeed358-del/Y-hub/pull/49), based on main8ccd41f. Previous verified remote `495ec4218622794228f6240b8c50bcda73720bc3`.

Final validation:2672 distinct Vitest tests across285 files (2599 passed in the broad run;8 files could not load due to ENOSPC, then all73 tests in those8 files passed on rerun). Workspace types, architecture/math/module guards and generated verifier check passed in the initial script; production build and36 Python tests passed after space recovery. The one-shot script therefore did not pass uninterrupted; all its checks were subsequently completed. Broad university SQL:98 tests passed (9 new); all31 recording SQL tests passed again on the final boolean-contract fix. All7 real local Auth/JWT/PostgREST tests passed on the final migration (1 new). Three Chromium scenarios passed; manager flows exercised queued and exhausted states, Arabic mobile screenshot inspected. No disabled tests or real provider run claimed.

Decision totals:42 locally complete /27 partial /2 missing. Decision61 is partial;46 and64 remain missing. Other classifications are unchanged. All production changes still require separate explicit approval.
