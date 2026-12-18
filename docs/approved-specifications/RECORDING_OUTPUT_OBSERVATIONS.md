Follow-up2026-12-13: [service-only evidence reader and source transfer](RECORDING_SOURCE_TRANSFER.md) add read access scoped to the current completed job. Reader migration20261213094407 depends on the unregistered observation migration below; neither was applied to production. The observation writer remains unchanged.

Follow-up2026-12-13: [the local media verifier](RECORDING_MEDIA_VERIFICATION.md) now fully decodes supported private snapshots and computes their whole-file digest. Persisted observations below still contain only sample evidence; no schema or ready-state change was added. Their2026-12-11 validation remains historical.

# Recording output observations — 2026-12-11

Decision46 remains partial. This increment persists scoped provider/storage sample evidence, without creating a catalog entry or certifying playable media. It follows the provider and private storage probes in [RECORDING_COMMANDS](RECORDING_COMMANDS.md). PR: [50](https://github.com/myazeed358-del/Y-hub/pull/50); base main `36fa1f5fea3bc87ff6b5dd782e6d4844d46b0d26`; previous verified remote `33bfbefa9a6b92c1726d0278632f74b4ba74a5fb`.

## Implemented behavior

`createRecordingOutputObserver` reads a service-only snapshot of a finished job whose provider state is complete. It requests completed output for that exact job, lecture and Egress identity, then calls the private storage probe. The observer validates all returned identities, object key, canonical positive int64 size/duration, strong ETag and prefix SHA-256 before persistence. Decimal strings preserve int64 precision. Full-string validation rejects trailing line terminators. Cancellation between stages prevents subsequent calls; no automatic retry is added. An already accepted database write is not undone by later cancellation or a lost acknowledgement.

Migration `20261211145734_recording_output_observations.sql` adds a private RLS-forced table with no direct privileges for browser roles or service_role. Only service_role can call the two narrowly scoped RPCs. The writer locks the job and rechecks its current revision, complete state, provider identity and UUID-derived object path. It stores the first observation and an Owner-only audit event atomically. Identical concurrent/repeated submissions return the same scoped receipt without extra audit events; changed evidence conflicts instead of overwriting the original. Audit failure rolls back the observation. The response exposes only job id, revision and observed=true.

The stored ETag and SHA-256 concern a bounded prefix observation, not an immutable media object or whole-file checksum. `duration_ns` is provider metadata, not independently measured media duration. `observed_at` is the database persistence time. The job revision and catalog remain unchanged. Conflicting evidence requires investigation; this increment provides no overwrite or reset operation.

## Verification

Implementation `8e633fa87ab2c0a3198399b5731b107f55f7e513`. All commands exited0:

- Full architecture verification:2867 Vitest tests/295 files,36 Python tests, workspace typechecks, architecture/math/module guards and production build. Log `/tmp/yhub-output-full.log`.
- After the final full-string validation refinement, all43 observer cases and strict server TypeScript passed. The full suite above had36 observer cases; the focused rerun includes seven additional trailing-terminator regressions and replaces that earlier focused result. No skipped or disabled tests. No unrelated implementation changed after the full run.
- Isolated PostgreSQL:143 tests, including seven new observation tests. Actual role denial, scoped/stale/invalid evidence, int64 preservation, concurrent idempotence, conflicting evidence, audit rollback and unchanged job/catalog are covered. Log `/tmp/yhub-output-sql.log`.
- Native local GoTrue/PostgREST:14 tests, including one new end-to-end RPC case covering service-only access, stale/foreign409 responses, repeat persistence, conflict and unchanged catalog. Log `/tmp/yhub-output-http.log`.
- `git diff --check` passed. No browser rerun for this backend-only change, and no actual provider/Storage/video playback test. Provider and Storage HTTP tests use injected fixtures.

## Read-only Supabase comparison

Project `rspdfdrmswixcmpozgzr` was inspected without writes on2026-12-11. Its ledger now contains73 entries: the nine recording migrations formerly pending were applied externally under different timestamps. Preserve these logical aliases; do not replay or repair the ledger merely to match local filenames.

| Local version | Registered version | Name |
|---|---|---|
|20261201113006|20261210194657|lecture_recording_catalog|
|20261203183258|20261210194707|lecture_recording_trash|
|20261204124855|20261210194708|lecture_recording_retries|
|20261205112853|20261210194709|recording_private_storage|
|20261207143201|20261210194711|recording_command_reservations|
|20261209102031|20261210194712|recording_reconciliation|
|20261209114303|20261210194713|recording_reconciliation_batch|
|20261210144307|20261210194714|recording_scheduler_checkpoint|
|20261210185254|20261210194716|recording_close_stop|

Production PostgreSQL17.11 has the expected recording_jobs columns (including closure_stop_claimed), forced RLS, and matching job_receipt/audit_job helper definitions. The new observations table is absent and its migration name is not registered. These are dependency/schema observations, not a full historical statement-hash certification or authorization to deploy. Local tests use PostgreSQL16. Current Supabase function-security documentation and the17.11 breaking-change notice were reviewed; this increment adds no ltree/btree_gist index, legacy cipher or custom operator. No production SQL mutation, migration, repair, Storage request, deployment or cron registration occurred.

The read-only production security advisor baseline is not clean:22 [RLS-without-policy notices](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy),102 [authenticated SECURITY DEFINER notices](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), one [mutable search_path warning](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable) for enforce_student_only_study_year, and [leaked password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Existing private deny-all tables and explicitly authorized RPCs can intentionally trigger the first two classes; no blanket policy/grant change was made. The latter settings remain unchanged. This production scan cannot assess the uninstalled observations migration; local negative SQL/HTTP tests assess its service-only boundary.

## Remaining work

The observer is injectable trusted-worker infrastructure; no HTTP entry point, scheduler hook or candidate scan invokes it yet. Next: bind media to an immutable version, validate the complete container/codecs/duration/playback, obtain authoritative semester dates, and connect verified ingestion to catalog finalization. Then verify actual provider/Storage behavior and deployment/cron operation. A bounded sample alone must never make a recording ready.

Decision totals stay42 locally complete,29 partial,0 not started. No other decision was recertified by this focused increment; see [the71-decision audit](DECISION_AUDIT_2026-11-23.md). Other account-wide Codex sessions are unavailable to this environment. PR50's previously published head33bfbef failed Vercel; the newest published head must pass its checks before merge.
