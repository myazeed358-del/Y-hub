# Bounded browser recording downloads — 2026-12-16

Decisions 49/64/65 advance but remain partial. Users can explicitly download an eligible recording through the private version-bound gateway, with ticket renewal, cancellation and a final authorization check. Playback and large-file streaming are still missing. Totals remain 42 locally complete/29 partial/0 not started; other decisions are not recertified by this increment.

Previous verified remote: `e00fda617d6d107b33d202f2c16a8cb89186d0f2` on feature/recording-output-evidence-20261211 / [PR50](https://github.com/myazeed358-del/Y-hub/pull/50). Main remains `36fa1f5fea3bc87ff6b5dd782e6d4844d46b0d26`. Implementation: fc1f1f0.

## Download contract

The gateway's existing authenticated POST now also returns exact decimal `bytes` and an opaque `representation` equal to the signed binding/catalog fingerprint. Successful ranges expose the same value through `X-Recording-Representation` and the explicit CORS expose list. This is additive to the existing v2 protocol. No object key, version ID, provider identifier, service credential or Storage URL is exposed. The existing current authorization, private/versioned-bucket checks, pinned versionId/If-Match and before/after range verification remain unchanged.

`downloadTransport.ts` retrieves the current browser session for every request and pins the first user identity. Requests go only to the configured HTTPS gateway, with Auth in headers and only the short-lived ticket in the query, no redirects, no-store and no-referrer. No Auth bearer or service credential is put in a query. Tickets stay in application memory without local persistence. It validates bounded ticket metadata, then fetches sequential contiguous ranges of at most1MiB. Every response must match the exact206 interval, total, length, MP4 MIME and original representation, with bounded actual stream length. No part is appended on failure.

Renewal happens before ticket expiry and at most once after a401 for any individual range. A renewed ticket must preserve the original representation and total size; catalog revision, version or account changes discard the assembled result.403/409, unavailable service, malformed data and network failures do not trigger generic retries. A fresh authorization POST after all parts arrive must still match before a Blob is returned. Server authority, not a client-side role or cached catalog row, remains decisive.

The transfer has a15-minute abort signal and15-second per-request/stream signals, including cancellation of a pending reader. Browser/transport abort support is required; the Supabase session promise itself is not cancellable, but late resolution is checked before network I/O. The download limit is128MiB of file content, checked before the first media request; peak memory can exceed that because assembly and Blob creation can copy bytes. Large recordings need a separate streaming/resumable path. Browser clock skew can conservatively reject near-expiry tickets.

## Catalog behavior

`VITE_RECORDING_DOWNLOADS_ENABLED=true` is an explicit build-time opt-in; unset is disabled. Existing server enablement and all deployment prerequisites remain separate. The button requires a ready, unexpired, untrashed row with download policy enabled for everyone, including managers. Students additionally require view permission; current enrollment/role checks remain server-side. A manager cannot bypass the download-disabled policy.

Only one transfer runs per mounted catalog. Progress and cancellation are visible in Arabic/English; policy mutations and pagination are disabled during transfer. Section/account/role navigation, refresh or unmount cancels pending work. Cancelled late progress/completion cannot publish over a newer transfer. Errors are generic and offer refresh; oversize files get the explicit limit. The UI does not claim that a browser saved to disk: it reports that the file was prepared.

Only a fully assembled and reauthorized Blob produces a transient object URL and a fixed `recording.mp4` download. No partial file, ticket or media is written to localStorage/IndexedDB. Object URLs are revoked on disposal/navigation/new download or after60seconds, and anchors are removed. No persistent/public media link or service worker is introduced. Already transferred or saved bytes cannot be recalled, and a permission change after the final check cannot be made atomic with browser delivery. Client assembly does not independently hash the whole file: it relies on the authenticated gateway and previously verified pinned version.

## Verification

PASS: full2969 Vitest tests across298 files (54 additional cases),36 Python tests, all workspace TypeScript, architecture/math/module guards, generated verifier and Vite build. Final complete verification exited0; no skipped/disabled tests.

- 144 focused cases passed across the recording catalog/commands/download/gateway suites, including34 transport cases,24 catalog cases,3 adapter/save cases,66 gateway cases and3 real client-to-handler contract cases. The last group runs actual handler and client logic with injected upstream HTTP; it is not hosted Storage/Auth.
- Strict standalone TypeScript checking of the handler, handler tests and client/handler contract test passed.
- Chromium passed390px Arabic student and1280px English instructor scenarios: saved file bytes/name match, expiry renewal, final denial/representation change, size preflight, cancellation, section departure, no overflow or page errors. Screenshots are under `/workspace/recording-download-screenshots`; media bytes are explicitly synthetic, not a playable-MP4 claim.

The first full run lacked the pre-existing tests' required VITE_SUPABASE_URL/ANON_KEY and failed collection. Verification uses explicit synthetic `https://isolated.test` / `synthetic-public-test` values. No production credentials or real media request are needed. A subsequent run was interrupted to align the UI with the existing manager download policy; the final results above come from the completed run. No tests are skipped or disabled. SQL/native Auth/PostgREST and worker suites were not rerun for this no-schema/no-worker change; previous168 SQL/16 native/78 worker results are historical.

Reproduce the full local checks from the repository root:

```bash
VITE_SUPABASE_URL=https://isolated.test VITE_SUPABASE_ANON_KEY=synthetic-public-test \
PATH=/workspace/.yhub-tools/node_modules/.bin:$PATH \
YHUB_PYTHON=/workspace/.yhub-venv/bin/python bash scripts/verify-architecture-refactor.sh
```

Browser fixture: run Vite locally with `VITE_RECORDING_DOWNLOADS_ENABLED=true`, the existing project URL, a synthetic anon key and PORT5175, then execute `scripts/test-recording-download-browser.mjs` with `YHUB_PLAYWRIGHT_MODULE=/workspace/.yhub-browser/node_modules/playwright-core/index.mjs`. The runner intercepts all external HTTP and tests `/online-lectures`; do not treat its fake Auth/media as production configuration.

## Production and remaining work

Fresh read-only Supabase comparison for rspdfdrmswixcmpozgzr on2026-12-16:73 registered migrations; lecture-recordings is private with versioning DISABLED. The five unregistered dependencies remain observations20261211145734, evidence reader20261213094407, receipts20261213201542, binding20261214194144 and delivery20261215142101. No new migration is added. The prior nine recording aliases remain registered and must not be replayed. This ledger comparison is not a historical schema/hash recertification; security-advisor findings from2026-12-15 remain historical and were not rescanned here.

No production SQL/migration/repair, upload, bucket/versioning setting, deployment or cron action occurred. The default-disabled browser and server flags are not enabled in production. Existing Vercel check for previous heade00fda6 failed; cause unknown without build logs. Inspect the latest published head before merging; do not bypass failed checks. Account-wide Codex sessions remain unavailable.

Remaining: trusted publication authority, authoritative semester dates and catalog finalization; browser playback/seeking; streaming/resumable large-file download and operational memory/slow-network testing; retention/lifecycle, controller/decoder isolation and hosted provider/Storage/browser validation; separately approved production enablement and deployment. Binding identity does not guarantee WORM or prevent privileged deletion. This implementation does not complete46/49/64/65 or authorize production rollout.
