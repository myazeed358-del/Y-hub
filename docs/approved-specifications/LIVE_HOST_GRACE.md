# Decision58: explicit closure and durable observed host grace

Decision58 moves from missing to **partial**. This package provides current-manager explicit termination, a persisted five-minute absence window evaluated by trusted observations, and provider-room closure/retry. It does not implement recording control or claim exact disconnect-event timing in a deployed provider.

## Explicit end

A confirmed moderator button requests `end_online_lecture`. The server locks and checks the current actor/section manager, then durably closes this online lecture. Closure and its immutable audit evidence share one transaction. Students, unrelated/former instructors, anonymous and service callers cannot invoke the manager RPC. Repeated authorized requests are idempotent. Academic schedule, enrollments and historical attendance are preserved; this is not cancellation/deletion of an academic lecture.

All existing admission and authority paths use the updated private `allowed` predicate and deny newly requested admission after closure, including for administrators. The Edge handler then calls room-scoped DeleteRoom. Provider failure returns503 with `closed:true` and an explicit pending-disconnection error; the closure is not rolled back. A confirmed Twirp `not_found`404 is treated as already absent. Future reconciliation retries closed rooms that still exist. The UI leaves only after a validated success, and explains potentially pending disconnection on failure. Success after a provider-initiated disconnect still belongs to the same lecture view; late success after navigation cannot close another lecture view.

## Observed absence

Private forced-RLS state records whether a host has ever been observed, absence start, closure, observation revision and watch ordering. Browser/service table access is revoked; only narrowly granted service RPCs can observe. The database chooses the clock and evaluates present identities against current admission and instructor/admin roles, not peer metadata.

A never-hosted room does not start the disconnected-host timer. Once a host has been seen, the first successful hostless observation starts a persisted deadline of absence start+5 minutes. Repeated observations preserve that deadline; a currently authorized host/admin observed before closure clears it. An observation at/after the deadline that still finds no host closes the room and emits one system audit event. Closure cannot be reopened by later host observations. Reassignment means the former instructor does not count as an authorized host.

Each provider read gets a server ticket first; a newer ticket invalidates old responses, and consuming a ticket prevents replay. Failed/malformed provider reads never count as proof of absence. A bounded100-room oldest-first watch batch allocates tickets before ListRooms, so known hosted rooms that disappeared from the provider are still observed as absent. Parent locks are acquired in UUID order across batches; a partial index serves pending watches. Rooms currently listed by the provider are also reconciled, including those outside that batch. Existing scope validation and authority propagation remain.

## Verification

Implementation **d97ecae**, PR48. PASS: broad2651 Vitest/282 files, then final61 focused lecture/Edge cases including5 later cases (2656 distinct Vitest cases in this delivery);36 Python;8 guard tests; workspace types, architecture/math/module guards, generated artifact and Vite build. Final app types passed after the acknowledgement-race fix. Final67 university SQL cases (8 new) and5 native Auth/PostgREST cases (2 new) passed on the final migration. No disabled tests. Other SQL suites and browser media tests were not rerun.

Repeatable checks: `scripts/test-university.sh`, native `supabase/tests/integration/test_lecture_authority.py`, Vitest lecture/Edge tests, final app types and `scripts/verify-architecture-refactor.sh`.

SQL cases cover durable/idempotent closure, exact-five-minute eligibility, unchanged deadlines across tickets, authorized return/admin intervention, stale/replayed observations, former-host exclusion, expired-room admission denial, private storage/RPC privileges, missing provider-room watch selection and required-audit rollback. Native GoTrue/PostgREST tests use real local tokens for manager denial, same-token admission withdrawal, service observation and expiry. SDK/provider operations are mocked. UI/repository tests exercise confirmation, malformed receipts, pending disconnection and both navigation/disconnect acknowledgement races. No browser media or actual LiveKit recording test is claimed.

## Limits and rollout

The five-minute window begins at the **first observed absence**, not an unobserved physical network disconnect. A present authorized host at the next successful evaluation resets grace even if wall time has passed the prior deadline; this avoids assuming continuous absence across missed observations. A host who joins/leaves entirely between polls can be missed. Exact disconnect/return timing and strict boundary enforcement still require authenticated provider event integration and operational scheduler verification. Scheduler delay, upstream outage and watch backlog affect when closure is evaluated. No scheduler was installed or enabled.

Previously issued30-second room tokens cannot be recalled by this database change. Logical closure denies fresh tokens; provider deletion/reconciliation must be verified for already-issued tokens and physical session teardown. Recording stop/finalization remains unimplemented because the recording infrastructure is absent. These are material reasons58 remains partial.

Migration `20261130094041_lecture_host_grace.sql` was created with Supabase CLI `migration new` and applied only in disposable local fixtures. Deploy reviewed SQL before the updated Edge handler, then verify the provider and scheduler, only after production approval. No production writes/deployments or migration reapplication occurred. Attempts to refresh the production migration inventory timed out twice; the last successful snapshot (2026-11-29) had54 registered through logical0056 and9 pending. This adds a tenth pending local migration relative to that snapshot, not a new live compatibility certification. Local PostgreSQL16 versus production17.11 remains a limitation.
