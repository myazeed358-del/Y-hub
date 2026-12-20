# Create-only recording candidates and full readback — 2026-12-14

Decision46 remains partial. The worker can now upload the exact verified snapshot to a content-derived candidate path without replacing an existing object, then read the entire object back and compare SHA-256. This is a point-in-time observation, not immutable version binding or catalog readiness.

Previous verified remote: `1e1d80c96b3ab0f55567cf46170c19456902313c` on [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Main remains `36fa1f5fea3bc87ff6b5dd782e6d4844d46b0d26`. Existing observation, source transfer, decoder and receipt work is preserved. Implementation: `7159b92`.

## Implemented contract

`workers/recording/stored.py` exports `upload_verified_recording` and `inspect_stored_recording`. Upload needs both the existing trusted SourceConfig opt-in and its own explicit `enabled=True`. No scheduler, endpoint or browser control invokes it. The caller must provide a trusted decoder result inside its live snapshot context; the current source evidence and complete persisted verification receipt must match, including exact job/revision, profile, bytes, digest, measured duration, frames, dimensions and audio.

Upload retains one regular snapshot descriptor after rechecking size, prefix, complete digest and metadata. It checks the current database evidence/receipt and bucket privacy, detects a snapshot change during those checks, then streams at most64KiB per chunk to `lecture-recordings/verified/{job_id}/{sha256}.mp4`. It supplies exact Content-Length, video/mp4 and `x-upsert: false`. Streaming rechecks the digest, metadata and deadline/cancellation. The original provider path is never overwritten. The upload acknowledgement must identify the exact bucket/key, and all JSON replies retain the existing bounded/duplicate-key/framing checks. No supplied URL, redirect, automatic retry, replacement, deletion or fallback path is used.

Before returning a `StoredObservation`, the worker checks current evidence/receipt/privacy again, HEADs the candidate for strong ETag/size/MIME, reads all bytes with If-Match and recomputes SHA-256, then rechecks HEAD/privacy/evidence/receipt. No file bytes, local path or credentials are returned to consumers. This does not add a database binding or mutate catalog/job readiness. Current evidence is not a new human authorization decision or an authoritative semester calendar.

An acknowledgement, streaming or readback failure may follow a committed/partial upload. The worker reports failure and leaves the candidate for explicit reconciliation. `inspect_stored_recording` can verify the derived path without the local snapshot still existing; it requires the same trusted summary and matching persisted current evidence, and never uploads a missing object. A conflicting path cannot be repaired by automatic overwrite/deletion. No orphan-cleanup policy is implemented.

## Limits and remaining work

Content-derived names and create-only writes prevent this helper from replacing a file; they cannot stop privileged later writes, deletion or bucket-publicity changes. The observation is not durable immutability. Supabase [versioning public alpha](https://supabase.com/changelog/object-versioning-lifecycle-policies) was reviewed but not enabled or assumed available. Future catalog finalization must use an authoritative immutable-version binding, fresh authority and semester dates. It must not use this observation alone as permission to publish.

This standard single-request upload conservatively caps size at5,000,000,000 bytes and the caller's smaller limit. [Current Storage documentation](https://supabase.com/docs/guides/storage/uploads/standard-uploads) recommends resumable uploads above6MB. Resumable/multipart transfer, production-scale verification, deployed controller/decoder process isolation, durable binding, final catalog access, scheduling and real provider/Storage/browser checks remain. Normal TLS is used; no deprecated CBC cipher is selected. Cooperative deadlines and per-I/O timeouts still require an OS/process watchdog for DNS stalls. No production upload or deployment was attempted.

## Validation

PASS:67 recording-worker tests (18 new candidate cases plus49 existing source/receipt/decoder cases), using generated MP4 and loopback TLS. The tests cover the full decode/receipt/upload/readback sequence, multi-chunk media, no-upsert collision, lost/invalid acknowledgement and explicit reconciliation, invalid/stale receipt, privacy changes, changed content/ETag/metadata, truncation, redirects/denial, expired snapshots, nonregular paths, mutation before and during transmission, cancellation and deadlines. An intentionally aborted request initially leaked into the next test's shared fixture state; the fixture now waits for that request to finish, and the complete67-test rerun passed.

PASS: complete architecture verification,2874 Vitest tests across295 files,36 Python tests, workspace type checks, architecture/module guards and Vite build. No skipped/disabled tests. No SQL/native Auth/browser rerun for this no-schema/no-UI increment; the prior154 SQL/15 native Auth checks remain historical. Local TLS implements the documented contract and is not a hosted Storage or production-scale test. No real provider/Storage request occurred.

## Production comparison and decision status

Fresh read-only ledger inspection on2026-12-14 still returns73 migrations. The nine previously mapped recording aliases remain registered and must not be replayed. Local20261211145734 observations,20261213094407 evidence reader and20261213201542 verification receipts remain unregistered, in dependency order. This increment adds no migration. No production SQL mutation, repair, migration, object upload, bucket change, versioning toggle, deployment or cron action occurred. The ledger is not full historical statement/schema recertification.

The fresh security advisor response still lists [RLS without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [mutable search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [authenticated SECURITY DEFINER execution](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) and [disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No clean production scan or broad permissions change is claimed.

Counts remain42 locally complete/29 partial/0 not started. No newly completed decision; other decisions were not recertified by this focused increment. Account-wide Codex sessions remain unavailable. Previous published PR50 head1e1d80c failed Vercel; inspect the newest published checks before merge.
