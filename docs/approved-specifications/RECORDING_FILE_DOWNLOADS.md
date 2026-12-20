# Saving a recording to a selected file

On 2026-12-18, commit `8b8d779` added **Save to file (up to 5 GB)** to eligible recording rows. The option appears in secure browser contexts with a native save picker and the existing download feature enabled. The 5,000,000,000-byte limit follows the verified recording upload pipeline. The original download and player continue to support up to 128 MiB in memory.

The picker runs during the user gesture. After selection, the client gets a download-mode ticket and checks its size before opening a writer. The first verified range opens a staged writable stream. Each write completes before the next request begins. The client checks the current identity, version fingerprint, exact byte interval and total throughout. It asks the gateway to reauthorize the complete transfer immediately before closing the file. A denial, changed representation, write failure, timeout or cancellation triggers an abort. A successful close enables the saved-file confirmation.

Existing file contents remain in place until the browser commits the staged write. Choosing a new name may create an empty file before the transfer starts. Browser implementations require staging space on disk. The native close operation is the commit point and the cancel control is disabled during that operation. A permission change after the final check cannot retract an accepted commit. An interrupted download must start again. The existing 15-minute transfer deadline also applies to this method and can limit slow transfers.

## Verification

195 focused cases passed. The file-specific cases covered write backpressure, final authorization, changed representation, disk-write and close failures, a stalled final session lookup, the size limit, picker dismissal and UI completion. The strict client/gateway contract type check passed.

The Chromium test selected an origin-private file handle in place of the operating-system dialog and used real writable file streams. With Arabic student and English instructor accounts, denial after the last byte preserved an existing file, and success replaced its contents with the expected bytes. A separate Chromium transport test generated 128 MiB plus 17 bytes in 129 authorized ranges and checked the saved size and endpoint bytes. These fixtures validate browser file behavior. The 5 GB maximum, native picker interaction and hosted end-to-end transfer still need operational verification. The browser script is [test-recording-download-browser.mjs](../../scripts/test-recording-download-browser.mjs).

## Decision and deployment status

Decisions 49 and 64 advance and remain partial. Their remaining work includes hosted validation, streaming playback for large recordings, and production enablement. The prior decision tally remains 42 locally complete, 29 partial, zero unstarted. No SQL or worker changes are included. Read-only inspection of project `rspdfdrmswixcmpozgzr` found 73 recorded migrations and a private lecture-recordings bucket with versioning disabled. The five pending dependencies are listed in [the playback report](RECORDING_BROWSER_PLAYBACK.md).

The previous verified PR #50 head was `b6d6b26f95a1f743dd62556a4a2fccfb12aad819`, based on main `36fa1f5`. A fresh comparison of all 69 advertised branch tips with the 2026-12-17 inventory found only the expected playback update to the PR branch. PRs #46 and #47 are already merged. Account-wide Codex session history remains unavailable.

The full workspace verification passed 3,020 Vitest tests across 300 files, 36 Python tests, workspace types, module and architecture checks and the Vite build.
