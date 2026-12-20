# Local media verification receipts — 2026-12-13

Decision46 remains partial. This increment persists the result of local media verification against the exact current database evidence. It does not prove a matching immutable object exists in Storage and does not mark a catalog entry ready.

Previous verified remote: `403e14200bce3b4d8e6b93bf37989ea528296104`, [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Main remains `36fa1f5fea3bc87ff6b5dd782e6d4844d46b0d26`. Existing provider, source and decoder work is preserved.

## Implemented behavior

`workers/recording/receipt.py` validates a trusted VerifiedRecording summary and supplied policy, then reopens the still-live private snapshot without following a final symlink. It rejects nonregular files, incorrect byte count/prefix/full digest, source metadata changes and expired snapshots before any write. It posts only job/revision, exact source evidence, profile, full SHA-256, measured duration, decoded frames, dimensions and optional AAC identity. No file bytes, local path or service credential is embedded in the payload. Responses must identify the exact job/revision/profile/digest.

Migration `20261213201542_recording_media_verifications.sql` creates a private forced-RLS table without direct browser/service table privileges. The writer locks the job and observation in that order and compares the complete submitted source evidence with the current finished/complete job's persisted observation. Missing/stale/foreign evidence conflicts. It validates the supported profile and positive/canonical summary fields, preserves int64 precision and records the first result with one Owner-only audit event in the same transaction. Identical submissions are idempotent, including concurrent callers. Any changed result conflicts; an audit failure rolls back the insert. No overwrite/reset is provided.

The service-only reader returns null for missing or stale scope and only exposes a receipt while its job revision and database source evidence still match. Duration, frame count and bytes are strings. Job state, catalog rows and access flags remain unchanged. `verified_at` records the database insertion time, not the time at which all media bytes were decoded.

No retry is automatic. Lost/invalid acknowledgements can follow a committed write; an explicit identical retry is safe while its evidence remains current. The tests exercise this ambiguity without reporting it as success or issuing a second automatic request.

## Trust and remaining limits

The profile `mp4-h264-aac-v1` represents the current supported local decoder contract. The database validates identity and structure; it cannot decode media or cryptographically attest that a service-role caller ran the verifier. The worker helper must consume a trusted verifier result inside its live context, never a browser-submitted object. The controller has network access; the decoder still needs separate network-disabled OS isolation. Test composition in one process is not deployment isolation.

A local receipt remains valid evidence of those local bytes even if Storage later changes; it is not a current-object/immutable-version certificate. Future binding must upload the exact verified snapshot and bind its full digest to an immutable stored version under fresh authority. Do not reopen the mutable original or finalize a catalog entry from this receipt alone. Real provider/Storage/browser checks, authoritative semester dates, catalog finalization and scheduling/deployment remain outstanding.

## Validation

Implementation: `79dfcc1` on PR50. Final checks passed:

- 49 recording worker tests (11 new receipt cases, 16 source-transfer and 22 verifier cases), using actual generated media and local TLS.
- 154 isolated SQL tests (8 new receipt cases), including concurrent duplicate/conflicting writers, precision, stale evidence, role denial and audit rollback.
- 15 native local GoTrue/PostgREST tests (1 new receipt scenario), exercising real local browser/service authentication and HTTP conflict semantics.
- Full architecture verification: 2874 Vitest tests across295 files,36 Python tests, workspace type checks, architecture/module guards and Vite build.

The first SQL run exposed two test-helper errors parsing SQL NULL as JSON; the helper now represents absent evidence as JSON null and preserves explicitly supplied evidence. The final full SQL rerun passed. No tests were disabled/skipped. No browser rerun for this backend increment and no actual hosted provider/Storage request. Local TLS fixtures exercise transfer/decode/receipt transport; native Auth/PostgREST and SQL separately verify the database contract. These are not production deployment or immutable-storage proof.

## Production comparison

Read-only ledger inspection remains73 registered migrations. The nine older recording aliases must not be replayed. Three new local migrations remain unregistered, in dependency order:20261211145734 observations,20261213094407 evidence reader,20261213201542 media verification receipts. No production SQL mutation, migration, repair, deployment, object upload or cron action occurred. Local SQL uses PostgreSQL16; production was previously observed as17.11. Historical statements/schema were not recertified by the ledger query.

The fresh read-only security-advisor baseline remains22 [RLS-without-policy notices](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy),102 [authenticated SECURITY DEFINER notices](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), one [mutable search_path warning](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable) and [leaked password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No blanket permissions/settings change was made or clean production scan claimed. This scan does not assess the uninstalled new table; local role/audit/HTTP tests assess its boundaries.

Counts stay42 locally complete/29 partial/0 not started, with no newly completed decision. Other decisions are not recertified by this focused increment. Account-wide Codex sessions remain unavailable. Prior PR50 head403e142 failed Vercel; inspect the latest published checks before merging.
