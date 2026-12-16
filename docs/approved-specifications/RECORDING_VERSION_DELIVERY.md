# Browser protocol extension — 2026-12-16

[Browser downloads](RECORDING_BROWSER_DOWNLOADS.md) now consume exact size and opaque representation metadata, with renewal and final authorization. The pinned-version gateway checks below remain intact; the new browser cap is128MiB and no production flag is enabled. Earlier checkpoint follows.

# Version-bound recording range delivery — 2026-12-15

Decisions49/64/65 advance within their partial implementation;46 remains partial. The private gateway now serves only the exact persisted Storage version authorized for the current user and catalog revision. It no longer derives an unversioned source as `<recording>.mp4` or issues an unbound ticket.

Previous verified remote: `4858d509fb45c1530fcdfa9ecf19de02f7e91333`, [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Main remains36fa1f5. Implementation: `3ea99a9`.

## Current authorization and binding resolver

Migration20261215142101 adds STABLE service-only `lecture_recording_delivery(p_recording,p_user,p_download)`. It joins the catalog's server job UUID to the same job and lecture, applies the existing current-role/enrollment/view/download/expiry/trash gate and returns the current version binding plus catalog revision. The binding reader independently requires matching current job/source/media evidence. Missing/stale/unbound records or a foreign lecture cannot produce a target. Browser roles, including application administrators/Owner, cannot call this resolver or choose the delivery user. Only the gateway's verified Auth identity is forwarded.

The existing catalog contract already specifies registration by server job UUID; this resolver enforces that convention and the lecture match. It does not link legacy arbitrary IDs, register/finalize records, set policy, change revision, or add audit events on reads. No new table or write privilege is added. Existing metadata-only readiness does not bypass the binding requirement.

## Gateway behavior

Authenticated POST resolves current access and exact binding before issuing a30-second v2 HMAC ticket. The ticket includes a canonical SHA-256 fingerprint of the validated binding/catalog revision; provider object/version IDs, path, ETag and service secrets stay server-side. Identity and download mode remain signed. Correctly signed v1 tickets are rejected and require renewal. Changing a bound version or catalog revision invalidates an old ticket even if access otherwise remains allowed. Fingerprints are independent of JSON property order.

Each authenticated GET resolves and matches that fingerprint, validates the bounded byte range against the stored size, checks a private versioning-enabled bucket and version-specific object info, then fetches only the persisted path with `versionId`, If-Match and Range. It checks206, exact total/start/end, ETag, Content-Length, video/mp4, identity encoding and bounded actual bytes. The final shorter range is allowed only at the bound file end. Unsupported unsafe-integer sizes fail closed; normal uploaded candidates are already capped far below that limit.

After buffering at most1MiB, the gateway rechecks the pinned version info, bucket privacy/versioning and current authorization/binding fingerprint, then ticket expiry before returning bytes. Revocation, stale source, deletion, version mismatch, publicity/versioning changes or changed catalog revision during I/O cause failure rather than publishing the buffered part. Missing versions never fall back to current or legacy paths; no signed Storage URL, automatic retry or redirect is introduced. Existing10-second abort-aware transport, response/input limits, no-store/CORS and generic errors are retained. Already delivered bytes cannot be recalled, and changes after the final checks cannot be made atomic with the network response.

The Storage REST versionId/info contract was checked against published storage-js2.116.0 and the current changelog; no SDK upgrade occurred. A range is not independently rehashed against the whole-file digest: delivery relies on the previously fully verified pinned version and its provider version semantics/ETag. Version IDs do not prevent privileged permanent deletion or bucket-policy changes. No DRM or permanent-retention guarantee is claimed.

## Validation

All final checks passed:

- 65 focused gateway cases (41 additional cases), including bound tickets, malformed/foreign targets, late revocation/catalog changes, legacy ticket rejection, version-specific info, private/versioning rechecks, missing-version no-fallback, exact range size/ETag/length, and final shorter ranges.
- Strict TypeScript checking of the Edge handler and its tests.
- 168 isolated SQL tests (6 new resolver cases) for current policy/enrollment/assignment, missing/foreign/stale bindings, readiness/expiry/trash, browser-role denial, precision and nonmutation.
- 16 native local GoTrue/PostgREST tests, with the existing fixed-version scenario expanded to verify resolver execution privileges, job/catalog scope, instructor/student policy and withdrawal.
- Full2915 Vitest tests across295 files,36 Python tests, workspace types, architecture/module guards and Vite build.

No skipped/disabled tests. No worker or browser rerun for this gateway/schema-only increment; prior78 worker tests are historical. Storage responses are injected HTTP fixtures; native Auth/PostgREST/SQL verify the actual local permission contract separately. No hosted Storage/media request, real browser playback or production deployment was performed.

## Production and remaining decisions

Fresh read-only project rspdfdrmswixcmpozgzr inspection still finds lecture-recordings private, with versioning DISABLED. The gateway rejects that bucket for media delivery; no versioning setting was changed. The migration ledger remains73 entries; previous nine recording aliases must not be replayed. Unregistered local dependencies are observations20261211145734, evidence reader20261213094407, media receipts20261213201542, version binding20261214194144 and delivery resolver20261215142101. No production SQL mutation/migration/repair, object upload, setting change, function deployment or cron action occurred. Local PostgreSQL16 differs from previously observed production17.11; ledger inspection is not historical statement/schema recertification.

Fresh advisor categories remain [RLS without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [mutable search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [authenticated SECURITY DEFINER execution](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) and [disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No broad permission change or clean production scan is claimed.

The gateway remains disabled by default. Fresh publication authority, authoritative semester dates and trusted catalog finalization, the browser player/download assembly and ticket renewal, retention/lifecycle planning, resumable transfer, operational deployment and hosted Storage/media/browser verification remain.46/49/64/65 stay partial;42 locally complete/29 partial/0 not started unchanged. Other decisions are not recertified by this focused increment. Account-wide Codex sessions remain unavailable. Prior published PR50 head4858d50 failed Vercel; inspect the latest head before merge.
