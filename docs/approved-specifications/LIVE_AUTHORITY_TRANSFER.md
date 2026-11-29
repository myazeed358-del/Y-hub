# Decision67: live moderator authority propagation

This package moves decision67 from missing to **partial**. The trusted reconciler now obtains a current database receipt containing both admission and moderator status for each connected identity. An instructor who no longer owns the section is removed; a currently authorized host already in the room receives updated moderator metadata. A demoted host who remains an enrolled student keeps ordinary media access but loses moderator UI. Existing server moderation RPCs continue checking current role/section ownership independently of metadata.

The service-only `lecture_participant_authority` RPC reads the existing admission predicate and current database role in one statement snapshot. No browser, including Owner, can invoke it. It has an empty search path and explicit EXECUTE revocations/grant. It exposes no content or secrets. The earlier boolean RPC remains intact for deployment compatibility. Course reassignment and user-role changes remain covered by their existing transactional audit triggers; no per-poll duplicate audit events are added.

The Edge reconciler validates the receipt's identity, room and boolean fields before acting. Unauthorized identities are removed. Changed or malformed moderator metadata is repaired using room-scoped `UpdateParticipant`; unchanged metadata produces no write. It does not call DeleteRoom or alter track permissions/devices. Upstream failures are counted and returned as503 for a later scheduler retry; inconsistent receipts do not grant authority or trigger an assumed denial. No browser receives provider credentials or a roomAdmin token.

The LiveKit adapter now observes `ParticipantMetadataChanged`; the installed SDK forwards this event for local as well as remote participants. LectureRoom derives its moderation controls from the latest local participant snapshot rather than retaining the original join receipt forever. Missing local identity fails closed. Membership/metadata updates do not reconnect the room or turn on devices. Existing admission, cancellation, late-action and reconnection protections remain.

## Practical verification

Implementation **d311c04**, PR48. PASS:2640 Vitest/282 files,36 Python,8 module guard tests, all workspace types, architecture/math/module guards, generated artifact and Vite build. Complete verification script passed. Final app types rerun after the combined handover test;45 focused cases passed.59 university SQL cases and3 native local Auth/PostgREST cases passed. No disabled tests. Other audit/academic SQL suites and browser media scenarios were not rerun.

- Focused45 Vitest lecture/Edge cases, including7 new: live gain/loss of moderator UI, local SDK metadata event, both promotion/demotion provider updates, malformed receipt rejection, upstream update failure, and combined old-host removal/new-host promotion without room closure.
- `scripts/test-university.sh`: isolated PostgreSQL with all migrations; a new case verifies current assignment, old-host denial, new-host moderation, student continuity, cancellation, browser denial and the real reassignment audit entry.
- `supabase/tests/integration/test_lecture_authority.py`:3 native local GoTrue/PostgREST cases verify all browser-role exclusions, reassignment using unchanged Auth tokens, and a demoted enrolled host retaining ordinary access while losing moderation. The service token is signed only with a randomly generated local fixture secret.
- Required workspace verification and final app types are recorded in the checkpoint. No real LiveKit service, recording, production deployment or browser end-to-end media test is claimed.

## Remaining work and deployment

**Not yet complete:** immediate event-driven reconciliation with a verified operational scheduler, actual provider validation, five-minute no-host handling (58), and recording continuity/control. Database snapshots and external provider calls are not one atomic transaction; overlapping changes may briefly leave stale display metadata until reconciliation. Server moderation actions still use current database authorization. This is not a guarantee of instant provider-side revocation.

Migration `20261129140759_lecture_live_authority.sql` was created using Supabase CLI `migration new` and tested only locally. Deploy the reviewed RPC before the updated Edge handler and configure/test reconciliation before relying on live propagation. These are future rollout steps, not actions performed here. A fresh read-only migration inventory confirms54 registered through logical0056, with this migration absent;9 local migrations are now pending. Existing registered logical versions must not be reapplied under different filenames. Statement hashes were not rechecked. Local PostgreSQL16 differs from production17.11.

No production SQL/write/deployment, branch deletion or force push. PR48 remains the publication vehicle, with its unresolved Vercel preview preventing merge until a passing check.
