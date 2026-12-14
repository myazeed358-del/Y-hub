# Fixed-version recording bindings — 2026-12-14

Decision46 remains partial. This increment pins a candidate to a specific Storage version, fully verifies that version's bytes and persists its identity with the current source and decoder receipt. It does not enable versioning, grant publication authority or finalize the recording catalog.

Previous verified remote: `3da52b9ca6ea990d75e56737e951fe83f155bf2f`, [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Main remains36fa1f5. Implementation: `c3ac707`.

## Version-specific worker contract

`workers/recording/version.py` adds `bind_recording_version`. The trusted SourceConfig and separate `enabled=True` opt-in are required. It accepts a trusted decoder result already matched by the persisted current source evidence and complete verification receipt. No local snapshot is needed because the entire remote version is read and hashed again.

The bucket must be private with `versioning_status: ENABLED`. The info endpoint must identify the derived `verified/{job_id}/{sha256}.mp4` key in lecture-recordings, explicit `is_versioned: true`, `is_delete_marker: false`, canonical UUID object/version identities, exact size and video/mp4. Objects uploaded before versioning, older unsupported schemas, disabled/suspended buckets and delete markers fail closed. Enabling versioning later alone is not sufficient evidence for an old candidate.

Without an explicit version ID, the worker discovers the current version once and then pins all subsequent info/HEAD/GET requests using `?versionId=<uuid>`. An explicit trusted ID can reconcile a noncurrent version without reading the current path. Strong ETag and matching metadata are required; the entire version is read with If-Match and compared against the persisted whole-file SHA-256. It rechecks pinned HEAD/info, bucket privacy/versioning and current database evidence/receipt before posting the binding. A missing/deleted version never falls back to the current object. Invalid IDs cannot inject query parameters. Errors remain generic; I/O and JSON use existing bounds, cancellation, normal TLS and no redirects/retries.

This is based on the [Supabase versioning public-alpha contract](https://supabase.com/changelog/object-versioning-lifecycle-policies) and published [storage-js2.116.0 request implementation](https://unpkg.com/@supabase/storage-js@2.116.0/src/packages/StorageFileApi.ts) and [response types](https://unpkg.com/@supabase/storage-js@2.116.0/src/lib/types.ts). No installed SDK was upgraded. The S3 alpha interface does not support targeting versions; the worker uses Storage REST. Normal TLS does not select deprecated CBC ciphers.

## Persistence and access

Migration20261214194144 creates a private forced-RLS `recording_version_bindings` table with no direct browser/service privileges. The service-only writer locks job, source observation and media verification in that order, then compares both entire current evidence objects. Missing/stale/forged evidence fails. Bucket/key/digest/size are server-derived, not accepted as caller-selected paths. Object/version IDs and a strong ETag are required; an object-version pair cannot be attached to two jobs. The first binding and one Owner-only audit event commit atomically. Identical concurrent repeats are idempotent; conflicting versions, identities or ETags cannot replace the first binding. Audit failure rolls back the insert.

The service-only reader returns a binding only while its job revision, source evidence and full verification receipt remain current. Bytes stay decimal strings. It does not contact Storage: a row does not certify ongoing availability or privacy. The database trusts the service worker to have run the remote checks; it cannot independently attest remote bytes or version semantics. Lost/invalid write acknowledgements can follow a committed binding; there is no automatic retry. A trusted controller can read the existing binding and explicitly reverify that exact version before retrying.

## Remaining integration and operational limits

A version ID pins content under the provider's version semantics, but it is not WORM retention or protection from privileged permanent deletion, bucket-publicity changes or lifecycle expiry. Future delivery must always target the persisted version and recheck current authorization/privacy, failing if that version is unavailable. The unversioned candidate observer is not a substitute. No catalog-ready transition, public playback URL, retention lock, scheduler or deployment is introduced.

Fresh publication authority, authoritative semester dates, version-aware delivery and catalog finalization, retention/lifecycle planning, resumable large-file transfer, isolated controller/decoder deployment and hosted provider/Storage/browser checks remain. Worker tests use local TLS and generated MP4; they do not establish production Storage behavior. The process watchdog/OS isolation requirements from the earlier stages still apply.

## Validation

All final checks passed:

- 78 generated-media/local-TLS worker tests, including11 new fixed-version cases: current-object rotation, explicit noncurrent version, missing/deleted version without fallback, disabled/legacy/versionless metadata, changed identity/digest/scope/privacy, lost acknowledgement, cancellation and timeouts.
- 162 isolated SQL tests, including8 new version-binding cases for idempotency, conflicting/concurrent writes, bigint precision, stale/forged evidence, direct/browser access denial and atomic audit rollback.
- 16 native local GoTrue/PostgREST tests, including the new version-binding role/conflict/current-reader/no-publication contract.
- Full2874 Vitest tests across295 files,36 Python tests, workspace type checks, architecture/module guards and Vite build.

The first SQL run found that PostgreSQL's regular-expression engine rejects the ETag repetition bound of512. The migration now checks string length separately from the character pattern; the full162-test rerun passed. No skipped/disabled tests. No browser rerun for this backend increment, hosted media request or production upload. Local TLS and native Auth/SQL separately exercise the worker and persistence contracts; they do not certify hosted versioning semantics or permanent retention.

## Production comparison

Fresh read-only inspection of project rspdfdrmswixcmpozgzr finds lecture-recordings private and `versioning_status=DISABLED`. The new worker will refuse it. No setting was changed and no old object was upgraded/re-uploaded. Production enablement and migration require separate explicit approval.

The ledger still contains73 migrations. The previous nine recording aliases remain registered and must not be replayed. Four local migrations are unregistered, in dependency order:20261211145734 observations,20261213094407 evidence reader,20261213201542 media verification,20261214194144 version binding. No production SQL mutation, repair, migration, upload, bucket/versioning change, deployment or cron action occurred. Local SQL tests use PostgreSQL16, versus previously observed production17.11; this inventory does not recertify historical statement hashes/schema.

Fresh advisor categories remain [RLS without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [mutable search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [authenticated SECURITY DEFINER execution](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) and [disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No broad permission change or clean production scan is claimed; the new uninstalled table is assessed by local SQL/HTTP tests.

Counts remain42 locally complete/29 partial/0 not started; no newly completed decision or recertification of the other decisions. Account-wide Codex sessions remain unavailable. Previous published PR50 head3da52b9 failed Vercel; inspect the latest published checks before merge.
