# Recording trash — 2026-12-03

Implementation `47ff5d4`, extending [PR49](https://github.com/myazeed358-del/Y-hub/pull/49); previous verified remote `870b7b9a75ba5e4625314fd8ecaf537935e5345c`.

Decision60 advances from missing to partial. This extends PR49's private catalog; recording creation and actual media delivery remain unimplemented. The catalog is not a video file store.

Current managers can move a recording to trash and restore it before the earlier of deletion+168 hours and the original access expiry. Database time decides eligibility. Deleted recordings fail the service-only view/download gate for every role, disappear from student lists, and cannot be shared or finalized. Same-state deletion does not renew the deadline. Mutations require the loaded revision and current course-management authority under lock; reassignment revokes the old instructor. Every state change and reset of sharing is atomically audited. Restore preserves the original expiry and resets viewing/download flags to private; managers must explicitly re-enable sharing.

The Arabic/English catalog shows trash status, the restore deadline and private restoration. Deletion requires confirmation. UI uses server restore eligibility, serializes mutations, aborts stale navigation requests and reloads authoritative data. Failures clear stale controls rather than asserting success. Expired trash entries remain visible to managers with restoration disabled.

Remaining: actual media transport/storage integration, physical deletion and cleanup scheduling. No purge worker, provider recording, retry processing, or deployment is claimed. Previously delivered bytes cannot be recalled. Decision60 remains partial until the complete media lifecycle is implemented and verified.

Migration: `20261203183258_lecture_recording_trash.sql`, generated through Supabase CLI; it requires `20261201113006_lecture_recording_catalog.sql`. Existing migrations were not rewritten. On2026-12-03 the read-only production inventory still contains64 entries and neither recording migration. Historical alias mappings in RECORDING_CATALOG.md remain relevant: do not replay registered logical migrations because timestamp names differ. No production mutation, migration repair or deployment occurred; explicit production approval remains required. Local validation uses PostgreSQL16 rather than production17.11.

The previous PR49 head870b7b9 has a failed Vercel deployment status; the public status provides no build error, only a link to authenticated deployment logs. It is not a merge approval. Main remains8ccd41f. This batch stays on the existing PR49 branch; no force push or work deletion. Other account-wide Codex task sessions remain unavailable.

Validation:2671 Vitest cases across285 files (4 new UI/repository cases);89 isolated university SQL cases (7 new trash cases);6 real local Auth/JWT/PostgREST cases (2 new);3 Chromium scenarios with intercepted transport (Arabic390 instructor/student, English1280 instructor), including deletion and private restoration in manager scenarios. Arabic trash screenshot inspected. No disabled tests or real provider/media claim.

Complete architecture verification passed, including all workspace types, architecture/math/module guards, generated verifier check, production Vite build and36 Python tests.
