# LatchFill release assessment

## Release candidate 0.2.0 on 2026-12-22

**Submit this ZIP instead of 0.1.0.** It adds the features below. The owner's decision to submit without an independent human review, a participant pilot or independent labels still applies.

- **Added since 0.1.0.** Saved custom details, everyday wordings, number boxes and radio buttons; saving a typed answer; a remembered profile per site; several degrees, jobs and projects; long answers; the side panel; resume import; the Alt+Shift+L shortcut; dark mode; duplicate profile; backup reminder.
- **New permission.** `sidePanel` shows the review beside the page. It grants no site access. The panel opens from the popup for one tab, and a review there lasts up to ten minutes instead of two.
- **New dependency.** PDF.js 6.5.438 reads resumes on the device in its own worker. The build disables its six network calls, and `verify:package` compares both files byte for byte. This is why the ZIP grew from 137 KB to about 711 KB.
- **Changed write check.** If a field was scrolled out of view after the scan, LatchFill brings it back and repeats every check before a write or undo. Covered, replaced or edited fields are still skipped.
- **Not reviewed separately.** The automated review below covers 0.1.0. The new code has the tests listed here and no independent review of any kind.

| Item | Record |
| --- | --- |
| Version and commit | 0.2.0 at the commit that adds this record |
| ZIP | `apps/extension/.output/latchfill-0.2.0-chrome.zip`, 711,245 bytes, SHA-256 `cbdabf2714502c99ddef9c27ed09f0b565a78e41925c61296e4aaf26ca76b86b`. ZIP timestamps can change the digest on rebuild. |
| Permissions and network | activeTab, scripting, sidePanel and storage; 0 outside requests in the lifecycle, side panel and resume checks |
| Unit and type checks | `pnpm check` and `pnpm test` (378) passed |
| Browser suites, Brave 159 | Package, practice build, vault, side panel, resume import and 12 of 12 simulated people passed |
| Benchmark, strict | 223 of 224 correct, 0 wrong, 0 unsafe, 154 of 154 fields left alone, 220 of 220 writes undone. The one failure is the known phone reformat |
| Synthetic evaluation | 0 wrong of 364 pre-checked, coverage 74.6% against a 75% goal |
| Lifecycle, Google Chrome 159 | Clean install, unsupported pages, update from `da8d66f` with a saved vault, uninstall and reinstall passed |
| Corpus and dependencies | `pnpm test:corpus` passed; `pnpm audit` found no known vulnerabilities |
| Still to do by hand | A physical toolbar click and side panel, Chrome's zoom at 200%, a screen reader, Windows and macOS |

## Release decision on 2026-12-22

**The owner is going ahead with the 0.1.0 store submission.** The independent human review, the participant pilot and an independently labelled evaluation have not been done, and the owner accepts releasing without them. The README, security policy and extension no longer describe LatchFill as a prototype for fictional data only. The README and security policy still say there has been no independent security audit.

The dated sections below are history. Their holds and open items describe the project at that time.

## Automated review on 2026-12-22

**Do not submit the ZIP from 2026-12-21.** An automated review found that it pre-checked the user's name, email and phone under some headings about other people. On the new synthetic evaluation that was 19 of 403 pre-checked answers. The fix brings it to 0 of 364.

- **Not human work.** The review, the walkthrough with 12 invented people and the 137-form evaluation were all automated. [AUTOMATED_REVIEW.md](AUTOMATED_REVIEW.md) has the findings, results and limits. The independent human review, the participant pilot and an independently labelled evaluation remain open.
- **Checks on the fixed code.** These passed: `pnpm check`, `pnpm test` (284), `pnpm build:samples`, `pnpm verify:package`, the production, practice and vault browser suites, `pnpm bench --strict` (203 of 204 correct, 0 unsafe, 203 of 203 restored), `pnpm test:corpus`, `pnpm eval`, `pnpm test:people` and `pnpm audit` (0 advisories). The browser suites ran in Brave 159. The lifecycle check passed in Google Chrome 159, updating from `86581f9`.

### Release candidate record

| Item | Record |
| --- | --- |
| Version and commit | 0.1.0 at the commit that adds this record. The form logic is unchanged since `9608af0`; only the setup and backup page wording differs. |
| ZIP | `apps/extension/.output/latchfill-0.1.0-chrome.zip`, 137,105 bytes, SHA-256 `1e9959ca845d5cad23dde8134e0c03bedbc0ca32d571463aea6ef292f64518fc`. ZIP timestamps can change the digest on rebuild. |
| Lockfile, toolchain and permissions | Unchanged from 2026-12-21 |
| Automated review | Done. Findings 1 to 3 fixed, the rest open and listed |
| Independent human review | Not done |
| Participant pilot | Not done. The simulated walkthrough does not count |
| Decision | Go ahead with store submission, by the owner on 2026-12-22 |

## Release preparation on 2026-12-21

**Superseded by the release decision on 2026-12-22.** At this point, store submission was on hold until independent review. Release work that could be done without a reviewer or participants was complete.

- **Private reporting.** GitHub private vulnerability reporting is enabled. [SECURITY.md](../SECURITY.md) describes what to report and asks for fictional data only. The README and the [privacy policy](../PRIVACY.md) point to it, and the packaged `PRIVACY.txt` matches.
- **Name.** The owner checked the Chrome Web Store and trademarks and found no conflict with LatchFill.
- **Development dependencies.** `pnpm.overrides` in [package.json](../package.json) moves `shell-quote`, `tmp`, `uuid`, `adm-zip` and `esbuild` to patched versions. `pnpm audit` now reports 0 advisories, down from 13 (1 critical), and `pnpm audit --prod` still reports 0. The production ZIP was rebuilt before and after the change. All files were byte-identical, so the shipped code is unchanged. WXT still declares esbuild `^0.27.1`. The override to 0.28.2 passed the production and samples builds and the full browser suite. Remove the overrides when WXT ships patched ranges.
- **Lifecycle.** The new [lifecycle check](../tests/e2e/lifecycle.mjs) passed in Google Chrome 159.0.8154.58. It covers the following, with 0 outside network requests:
  - **Clean install:** setup opens, the manifest has only the three permissions, no host permissions or content scripts, nothing is stored before setup and the three offline documents are bundled.
  - **Unsupported pages:** `http:`, `chrome://version` and `about:blank` show **No form connected** without touching the page.
  - **Update:** a vault created by the previous public build (1588233) survived an in-place update. The update did not reopen setup and ended the unlock. A wrong passphrase was refused, and the right one opened the same profile.
  - **Uninstall:** after uninstalling, a reinstall started with no IndexedDB vault and no local or session storage.

  The update ran through `Extensions.loadUnpacked` on the same path, not a store CRX update.
- **Store materials.** [store/listing.md](../store/listing.md) drafts the summary, description, category, single purpose, permission justifications, remote code answer, data usage disclosures, privacy URL, visibility and reviewer notes. A 440 × 280 [promo tile](../store/promo/small-tile-440x280.png) joins the five screenshots. The dashboard was not opened and nothing was submitted.
- **Compatibility.** The README now lists tested browsers, supported pages and controls, benchmark counts and known gaps.
- **Checks.**
  - `pnpm check` and `pnpm test` (280) passed.
  - `pnpm build:samples`, `pnpm build` and `pnpm verify:package` passed. The manifest has activeTab, scripting and storage only.
  - The full Brave `test:e2e` passed, including F01, the vault, the workshop rehearsal and the strict benchmark. The benchmark verified 190 of 191 writes, with 56 pre-checked and 134 confirmed. There were 0 wrong and 0 unsafe answers, all 121 exclusions were left alone and all 190 verified writes were restored. The one failure is the known phone reformat.
  - `pnpm test:corpus` had no mistakes: 27 of 27 development answers and 31 of 31 held-out answers.

### Superseded candidate from 2026-12-21

| Item | Record |
| --- | --- |
| Version and commit | 0.1.0 at `7b2a7ae` |
| ZIP | `apps/extension/.output/latchfill-0.1.0-chrome.zip`, 135,308 bytes, 10 files, SHA-256 `5743b4accbb0871a46cb8373280a4d8a4174745448cff46df062c35b7e2494bd`. ZIP timestamps can change the digest on rebuild. The extracted files matched the tested candidate. |
| Lockfile | SHA-256 `0ce29961f04f0949ce52620fdd2924f7728ad161bc4325d39201b82e543c52e7` |
| Toolchain | Ubuntu 26.04.1, Node 22.23.4, pnpm 10.28.2, WXT 0.20.27, React and React DOM 19.3.1 |
| Browsers | Google Chrome 159.0.8154.58 for the lifecycle check, Brave 159.1.101.63 for the browser suite |
| Permissions and network | activeTab, scripting and storage only; 0 outside requests in the lifecycle check |
| Backup, restore and update | F10 and the vault suite passed; update from 1588233 kept the vault |
| Independent review | Not done |
| Participant pilot | Not done |
| Decision | Hold. Submit only after the owner decides, preferably to Private or Unlisted visibility first |

### Still open

1. **Independent human review** of the vault, permissions, write binding, data flows and dependencies.
2. **Consented participant pilot**, with paired manual and assisted timings and comprehension checks.
3. **A larger evaluation** with independently labelled new families. The project's own minimum is 300 held-out answers before quoting precision.
4. **Manual checks:**
   - a physical toolbar click;
   - Chrome's own zoom at 200%;
   - a screen reader;
   - Windows and macOS.
5. **Store dashboard:** register the developer account, enter the listing and privacy answers from [store/listing.md](../store/listing.md), upload the ZIP and choose visibility.

## Safety follow-up on 2026-12-21

**Store submission and participant testing remain on hold until independent review.** Both reproduced form-protection blockers below are fixed. The owner also loosened the card rule.

- **Other people (blocker 1).** Family words in a field's text, its legend, form headings, the form name or the page title protect the form. Role words such as supervisor, co-applicant, recipient or friend count inside the form only. The heading text and positions around every field are now rechecked before each write and undo. Renaming "Applicant details" to "Child details" or to "Dev's details" after the preview produced zero writes.
- **Linked controls (blocker 2).** A password or sign-in button protects every control that submits with it, including controls linked from outside with the `form` attribute. Controls outside any form count as one group. A one-time code protects only itself, so F01 is unchanged.
- **Card rule (owner decision).** Card controls and payment wording in the title, headings or buttons no longer protect the whole form. Non-card fields there are offered unchecked. Card fields and fields under a card or payment heading stay protected.
- **Restore.** After **Restore verified backup**, settings opens the restored profiles with the passphrase used to verify the file. Before this change, the page stayed locked on Vault and backup, so restored profiles looked missing. The privacy policy wording was updated to match.
- **Settings and setup.** Opening or refreshing settings shows saved profiles while unlocked, the passphrase form when locked and setup when nothing is saved. Setup asks for a college email only for Student or Teacher or professor, and keeps a saved or typed address visible.
- **Checks.** check, test (280), build, build:samples, verify:package (activeTab, scripting, storage), diff --check and the full Brave `test:e2e`. The strict benchmark verified 190 of 191 writes, left all 121 exclusions alone and restored all 190 verified writes. The new `people` page failed the previous scanner with 11 unsafe offers. Restore was also reproduced and rechecked in the samples build.

## 0.1.0 follow-up on 2026-12-21

**Source publication approved. Store submission and participant testing remain on hold.** The owner reviewed the work and authorized a GitHub push. Two separate automated reviews examined the candidate. Independent human sign-off and a consented pilot are still outstanding.

### Changes and verification

- **Zoom and keyboard access (B16, T23).** Before the fix, a 420 px popup overflowed a 400 px layout viewport at 200% browser zoom. The [popup](../apps/extension/entrypoints/review/popup.css) now fits the available width. On narrow layouts the buttons wrap, the review list scrolls and the action area stays accessible. Hide and Reveal have matching visible and accessible names.
- **Browser coverage.** The [packaged tests](../tests/e2e/package.mjs) use [browser zoom](../tests/e2e/reflow.mjs) in a tab hosting the popup document. At 200% the 800 × 600 and 640 × 600 viewports provided 400 × 300 and 320 × 300 CSS pixels. The checks cover horizontal overflow, errors, focus visibility, Fill, Undo, Cancel and Lock. Google Chrome 159 also passed a separate reflow check. The actual Chrome toolbar popup at normal zoom measured 420 × 600 on the saved-profile flow, filled four approved choices on a fictional page and restored all four. Manual zoom in the toolbar and screen-reader testing remain open.
- **Bundle (B18).** The production manifest now includes the final name, a description and [five PNG icons](../apps/extension/public/icons/). The ZIP includes the [MIT license](../LICENSE), [third-party notices](../THIRD_PARTY_NOTICES.txt) and policy. Settings opens all three offline. The package verifier checks the bundled document contents, versions of React, React DOM, Scheduler, WXT, @wxt-dev/browser and the Rolldown helper, and the three permissions. The build uses a stable archive name across checkout directories.
- **Privacy and listing.** The [public policy](https://github.com/ayushchandrapatel7051/LatchFill/blob/main/PRIVACY.md), raw text and general questions page were accessible without signing in. Onboarding explains that websites can read inserted answers before submission. The [five screenshots](../store/screenshots/) are 1280 × 800 RGB PNGs taken in the production build with fictional data. They stay outside the ZIP.
- **Checks.** Type checks, 279 unit tests, production build, ZIP verification and the Brave browser suite passed. F01 verified three approved writes, left the aggregate and verification code blank, recorded zero submissions and preserved a later edit while restoring two fields. The benchmark verified 183 of 184 writes, left all 101 exclusions untouched and restored all 183 verified writes. One test page reformatted a phone number and the extension stopped on the uncertain write.
- **Security review.** The two automated inspections found no new permission, disclosure or submission path in the changes. The ZIP requests only activeTab, scripting and storage. The production audit reported zero advisories. The full audit still reported 13 development advisories including one critical. The dependency review and private reporting channel remain open.
- **Workshop rehearsal (B19).** Both [workshop layouts](../fixtures/pilot/README.md) passed the [automated rehearsal](../tests/e2e/pilot.mjs). Five verified writes and five restores per layout, no writes before approval, two exclusions and zero submissions. The facilitator now asks users to undo while the popup remains open. The automated placement test covers later edits separately. No participants were recruited and no paired times or comprehension results were collected.

### Remaining decision (B20)

The owner deferred the wrong-person fix. Name and email started checked under certain other-person headings, and the page could change the heading after preview. Users can uncheck rows before pressing Fill. The owner intends email to be available on login and payment forms. The difference between inline and externally associated controls still needs a consistent rule. See the historical reproductions below. Review these risks before participant testing. Obtain independent human review, resolve the remaining safety and maintenance issues, complete the evaluation and consented pilot, and recheck the store declarations before release.

## Historical release decision for 0.1.0 on 2026-12-20

**Hold Chrome Web Store upload, distribution and participant testing.** The production popup wrote answers after the form changed whom it was asking about. It also offered email on forms that should have been protected. Both failures were reproduced with fictional profiles on intercepted pages in headless Google Chrome. No form was submitted. B18 and B20 remain open. B19 has materials only.

### Reproduced release blockers

1. **Wrong person within the same form.** [The scanner](../packages/adapter/scan.ts#L173) uses a fieldset legend for ordinary section context. [Heading revalidation](../packages/adapter/scan.ts#L270) is specific to mixed payment fields. An ordinary form headed “Child details” or “Supervisor details” preselected the active profile's full name and personal email and offered its date of birth unchecked. “Guardian details” correctly protected all three. In a separate check, changing only the heading from “Applicant details” to “Child details” after preview and pressing Fill wrote both preselected values. The website could read them immediately. Test both static headings and a heading change on the same elements. Require no suggestions for another person and zero writes after the change. Bind the relevant heading context to the review and recheck it before assignment and undo.
2. **Protected form missed.** [Form-level checks](../packages/adapter/scan.ts#L218) search descendants. With Personal email inside a form, move its password input outside and preserve ownership with the HTML `form` attribute. The email changed from protected to checked and was written after approval. An externally associated card input or Sign in button produced the same email write. Password and card fields remained empty. Check associated controls and submitters on scan and apply. Test each layout against its inline equivalent and add a case where the association changes after preview. Require zero email offers or writes on those protected forms.
3. **Incomplete release ZIP.** [Production config](../apps/extension/wxt.config.ts#L8) emits “LatchFill Development” with no description, icons entry or PNG. [Package validation](../scripts/manifest.mjs#L3) permits the omissions and its asset list rejects PNGs and notice files. Set the chosen public name, provide a description of at most 132 characters and include a declared 128×128 PNG. Add tests for missing, misnamed and wrong-sized files while preserving the permission and asset restrictions. See Google's [manifest preparation](https://developer.chrome.com/docs/webstore/prepare) and [image requirements](https://developer.chrome.com/docs/webstore/images).

### Other release work

- **Privacy and listing.** [Setup](../apps/extension/components/Setup.tsx#L53) says everything stays on device. Distinguish encrypted local storage from disclosure to the destination as soon as answers are inserted, as the [review warning](../apps/extension/components/Review.tsx#L253) does. Check this wording during onboarding and review. The local release plan's storage justification is obsolete. [Session handling](../apps/extension/session.ts#L15) caches derived key bytes in `chrome.storage.session` across views until lock, browser exit or invalidation, with no idle timeout. Profiles and mappings persist in encrypted IndexedDB. Include temporary review data, scanned page metadata, website access, retention, backup and deletion in the [public privacy policy](https://developer.chrome.com/docs/webstore/program-policies/privacy). Google [requires disclosure for local processing](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq). Complete [purpose, permissions, remote code and data declarations](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).
- **Store evidence.** No published policy URL or store screenshots were found in the repository. Prepare at least one screenshot with fictional data at 1280×800 or 640×400. Confirm the [listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), distribution, [verified contact](https://developer.chrome.com/docs/webstore/set-up-account) and [two-step verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification) in the publisher account. No dashboard access, upload or submission was attempted.
- **Accessibility.** With simulated 200% CSS zoom the production popup measured 840 px across in an 800 px viewport. The [fixed 420 px width](../apps/extension/entrypoints/review/popup.css#L2) can push actions beyond the right edge. [The 900 px test](../tests/e2e/package.mjs#L614) misses this. Require no horizontal scroll at the actual cap and check keyboard access to Fill, Undo and Lock. Manual native zoom, screen reader, restricted-page and toolbar checks remain open.
- **Dependencies and licensing.** `pnpm audit --prod` reported zero advisories. The full audit reported 13 in the development toolchain across adm-zip, shell-quote, tmp, uuid and esbuild (1 critical, 7 high, 4 moderate, 1 low). Review the [critical shell-quote advisory](https://github.com/advisories/GHSA-w7jw-789q-3m8p) in the WXT → web-ext-run → fx-runner chain and resolve or document each exposure before rebuilding. No runtime exploit was established. Confirm the final name and project license. Include the applicable dependency notices and check the resulting archive. No license or notices were found in this ZIP.
- **Independent gates.** Recheck the corrected package and obtain independent review of permissions, write authorization, mappings, vault, recovery and build dependencies. Establish a private reporting channel. Rehearse upgrade, migration, uninstall data handling and remaining manual and fault cases. Expand independent evaluation before the consented fictional-data pilot. The paired 30% median time-saving goal remains unmeasured. Require a new build digest and explicit release decision.

### Evidence for this assessment

- Commit `b5791e40d592c48938ce85a671135e3e4a104803`. ZIP `apps/extension/.output/latchfill-0.1.0-chrome.zip` was 111,201 bytes, SHA-256 `c843084a090ccb2fca1d5074e83c4d34f83590a93cb43c1968c717888c7b8946`. Lockfile SHA-256 `5bad6f125714d8fd855089eea3ba6102529b071a8d7de9c82223a55640b87c13`. The earlier ZIP in `.output/verified/` is a different build of the same version.
- Ubuntu 26.04.1, Node 22.23.4, pnpm 10.28.2, WXT 0.20.27, React and React DOM 19.3.1, Scheduler 0.28.0, Playwright Core 1.61.0. `pnpm check`, `pnpm test` (263 tests), `pnpm build` and `pnpm verify:package` passed. A clean archive of the commit with an offline frozen-lockfile install reproduced all 10 files byte for byte after extraction. Root MV3 manifest, only `activeTab`, `scripting` and `storage`, no host permissions or persistent content scripts, and extension-page CSP with local scripts and connections disabled. No fixture or sample markers detected.
- `CHROMIUM_PATH=/usr/bin/brave-browser pnpm test:e2e` passed in headless Brave 159.1.101.63. Production, practice and vault checks also passed in headless Google Chrome 159.0.8154.58 using a temporary launcher with `Extensions.loadUnpacked`. Re-loading on restart opened a second setup view. Waiting for that view before opening settings confirmed a locked vault and empty session storage. Longer packaged flows simulated the popup in a tab. No unexpected HTTP(S) requests were observed by the interceptors.
- A separate Chrome run exercised the actual production popup via `Extensions.triggerAction`, with a synthetic saved profile and F01. Preview made zero writes. Approval filled three answers, leaving aggregate and OTP blank. Undo preserved a simulated edit and restored two. Zero submissions. Automated uninstall completed in the disposable profile. On 20 invocations with 50 controls and an unlocked vault, the second run's p95 from action through visible scan count was 60 ms. These were automated checks.
- The strict benchmark passed with 183 of 184 correct, 101 of 101 exclusions preserved and 183 of 183 verified writes restored. One known phone reformat produced an uncertain write. The two failures above were separate cases outside that benchmark. `pnpm test:corpus` produced 31 correct preselected answers across ten held-out families. The older [CSV](corpus.csv) remains historical. The sample falls below the project's 300-answer minimum for public precision claims.

---

## Historical assessment for 2026-12-19

**Decision on 2026-12-19 — hold distribution and participant testing.** B18 has an automated and local inspection pass. Independent security review remains open. B19 has materials only. This is an interim B20 assessment without pilot evidence or release approval.

### Tested build

- Extension 0.1.0 at `a8b1eb7696e5f80bc7f5962080cb412c94e8516a`. Later pilot materials and verification notes are outside the extension.
- Rechecked production ZIP in `apps/extension/.output/verified/` with SHA-256 `ee9b2b777e27d2128f18f8b033fa08dcc09869798982255af73ec18823fb3a47`. This identifies one build. ZIP timestamps can change the digest on rebuild.
- Lockfile SHA-256 `5bad6f125714d8fd855089eea3ba6102529b071a8d7de9c82223a55640b87c13`.
- Ubuntu 26.04.1 x86-64, Node 22.23.4, pnpm 10.28.2, WXT 0.20.27, React and React DOM 19.3.1, Scheduler 0.28.0. Playwright Core 1.61.0 drove headless Brave 159.1.101.63.
- Checks run with `pnpm check`, `pnpm test`, `pnpm build`, `pnpm verify:package`, `pnpm test:corpus` and `CHROMIUM_PATH=/usr/bin/brave-browser pnpm test:e2e`. The suite runs both production and isolated practice builds. The action was triggered by Chromium's debugging protocol. No manual toolbar claim is made.

### Verification matrix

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

### Scope and evidence gaps

The frozen matcher report in [corpus.csv](corpus.csv) contains 20 development families and 10 evaluation families. There were 31 answerable held-out questions and 30 preselected answers. One expected suggestion was missed and no incorrect preselection was observed. These small synthetic families share a profile and were authored alongside the implementation. Independent labels and at least 300 preselected evaluation answers are required before reporting public precision. Keep future evaluation families separate from any tuning.

The optional `pnpm test:latency` path was exercised with the verified ZIP and 20 local invocations on a 50-control page. Nearest-rank p95 was 66 ms from simulated toolbar invocation to visible temporary preview. This does not measure unlock time, a saved-profile workflow or human completion speed.

The adapter supports visible labeled top-document native controls with conservative matching. It excludes offscreen controls, complex widgets, frames, multiple selects and uncertain metadata. Sites can act on input events, replace elements, or change values without observable edits. Undo cannot retract disclosure. The review and undo deadline is two minutes. A navigation or lost result requires inspection and a fresh invocation.

### Before a pilot or release

1. Keep sensitive work local. Obtain independent review of authorization, storage, cryptographic use, mapping scope, backup parsing, dependencies and package contents. The earlier public prototype already includes write and undo behavior. Do not distribute it for live personal data.
2. Resolve the manual and fault-testing gaps above. Recheck the actual Chrome toolbar, browser versions, clean install, update, uninstall and migration handling. Verify license obligations, notices, icons, supported environments, privacy disclosures and a private reporting channel.
3. Expand and independently label the evaluation corpus. Collect consent before using the [pilot materials](../fixtures/pilot/README.md). No recruitment, measurements with participants, external sharing of sensitive work or store publication occurred in this assessment.
4. Record paired completion times, comprehension, abandonment and any safety incidents. The 30% median time-saving target is unmeasured. Keep the release on hold until the owner has reviewed all results and explicitly approved distribution.
