# LatchFill private prototype assessment

**Decision on 2026-12-19 — hold distribution and participant testing.** B18 has an automated and local inspection pass. Independent security review remains open. B19 has materials only. This is an interim B20 assessment without pilot evidence or release approval.

## Tested build

- Extension 0.1.0 at `a8b1eb7696e5f80bc7f5962080cb412c94e8516a`. Later pilot materials and verification notes are outside the extension.
- Rechecked production ZIP in `apps/extension/.output/verified/` with SHA-256 `ee9b2b777e27d2128f18f8b033fa08dcc09869798982255af73ec18823fb3a47`. This identifies one build. ZIP timestamps can change the digest on rebuild.
- Lockfile SHA-256 `5bad6f125714d8fd855089eea3ba6102529b071a8d7de9c82223a55640b87c13`.
- Ubuntu 26.04.1 x86-64, Node 22.23.4, pnpm 10.28.2, WXT 0.20.27, React and React DOM 19.3.1, Scheduler 0.28.0. Playwright Core 1.61.0 drove headless Brave 159.1.101.63.
- Checks run with `pnpm check`, `pnpm test`, `pnpm build`, `pnpm verify:package`, `pnpm test:corpus` and `CHROMIUM_PATH=/usr/bin/brave-browser pnpm test:e2e`. The suite runs both production and isolated practice builds. The action was triggered by Chromium's debugging protocol. No manual toolbar claim is made.

## Verification matrix

| Checks | Observations and limits |
| --- | --- |
| T01–T02 | Nine role presets checked in unit tests. Removing Student and adding Job seeker preserved the institution. Use once, fill, undo, close and reopen left no profile in the queried stores. Only the separate fixture build includes the practice profile. |
| T03–T04 | A second profile was created, renamed, selected and deleted. The blank profile showed no prior values. Profile records own their mappings. A combined deletion of a mapped profile needs a separate browser rehearsal. |
| T05–T07 | Checked synthetic markers against IndexedDB, Chrome storage, URL and observed console messages. Tested wrong phrase, altered metadata and ciphertext, concurrent writes, transaction abort, lock and simulated clock movement during a queued batch. A browser quota override failed to reliably force exhaustion. An injected quota exception exercised the rejection path. Real full-disk behavior and physical sleep remain unverified. |
| T08–T09 | Action bound to one top document. A subframe was ignored and a same-origin navigation invalidated the review. Restricted schemes covered by origin unit tests. Manual Chrome grant and restricted-page UX remain pending. |
| T10–T12 | F01–F05 cover explicit aliases, semesters, address types, conflicting purposes, missing units and role scope. Date checks include a leap day. Only one academic program is supported. |
| T13–T17 | Preview and cancellation left all fields empty. Subset approval wrote only selected answers. F01 verified three writes, blank aggregate and OTP, zero observed submissions. Replaced inputs, occupied fields, sign-in controls and changed options were refused. Discarded writes stopped execution. |
| T18–T19 | Fill once, skip, explicit save, unchecked remembered suggestion, structural change and revocation tested. Origin isolation and invalid references also have unit coverage. Manual correction is limited to allowlisted text purposes. |
| T20–T22 | Editing one of three writes preserved that edit and restored two. A replaced control and an observed edit back to the same text were preserved. Custom facts and mapping removal are supported. Repeat end-to-end deletion of a mapped fact before a pilot. |
| T23 | Keyboard checks included mask, reveal, approval, cancellation, lock and undo. CSS 200% zoom and a narrow viewport were simulated. Native zoom, screen reader and full focus traversal remain manual. |
| T24 | Inspected MV3 ZIP, entry points, CSP and permissions. Only activeTab, scripting and storage were listed. Removed the module preload fetch fallback. No observed external HTTP(S) requests in intercepted browser flows. Static asset checks and request interception cannot establish total absence of networking. |
| T25–T26 | Rotated passphrase and unlocked with its replacement. Verified a prior backup with the old phrase. Cancelled reset, confirmed typed reset, empty-only restore and a second clean browser restore passed. Malformed, oversized, duplicate and unknown-version inputs rejected. No migration from earlier releases tested. |
| T27–T28 | Replayed a consumed command in the browser harness and observed rejection. Competing review declined. Markup rendered as text and overlong labels stayed excluded. |
| T29–T30 | Terminated the background worker after claim and completed the bound review. Tested lost receipt by dropping a real response in the harness. Closing the original tab during the second write reported one verified write. Opening an identical page produced zero writes. |

## Scope and evidence gaps

The frozen matcher report in [corpus.csv](corpus.csv) contains 20 development families and 10 evaluation families. There were 31 answerable held-out questions and 30 preselected answers. One expected suggestion was missed and no incorrect preselection was observed. These small synthetic families share a profile and were authored alongside the implementation. Independent labels and at least 300 preselected evaluation answers are required before reporting public precision. Keep future evaluation families separate from any tuning.

The optional `pnpm test:latency` path was exercised with the verified ZIP and 20 local invocations on a 50-control page. Nearest-rank p95 was 66 ms from simulated toolbar invocation to visible temporary preview. This does not measure unlock time, a saved-profile workflow or human completion speed.

The adapter supports visible labeled top-document native controls with conservative matching. It excludes offscreen controls, complex widgets, frames, multiple selects and uncertain metadata. Sites can act on input events, replace elements, or change values without observable edits. Undo cannot retract disclosure. The review and undo deadline is two minutes. A navigation or lost result requires inspection and a fresh invocation.

## Before a pilot or release

1. Keep sensitive work local. Obtain independent review of authorization, storage, cryptographic use, mapping scope, backup parsing, dependencies and package contents. The earlier public prototype already includes write and undo behavior. Do not distribute it for live personal data.
2. Resolve the manual and fault-testing gaps above. Recheck the actual Chrome toolbar, browser versions, clean install, update, uninstall and migration handling. Verify license obligations, notices, icons, supported environments, privacy disclosures and a private reporting channel.
3. Expand and independently label the evaluation corpus. Collect consent before using the [pilot materials](../fixtures/pilot/README.md). No recruitment, measurements with participants, external sharing of sensitive work or store publication occurred in this assessment.
4. Record paired completion times, comprehension, abandonment and any safety incidents. The 30% median time-saving target is unmeasured. Keep the release on hold until the owner has reviewed all results and explicitly approved distribution.
