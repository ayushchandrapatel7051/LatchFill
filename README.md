<div align="center">

<img src="apps/extension/public/icons/128.png" width="96" height="96" alt="LatchFill logo">

# LatchFill

**Review every saved answer before it reaches a form.**

A privacy-first Chrome extension that suggests answers from an encrypted local vault,<br>
explains where each one came from and fills only what you approve.

[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4.svg?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6.svg?logo=typescript&logoColor=white)](tsconfig.json)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=black)](package.json)
[![Version 0.2.0](https://img.shields.io/badge/version-0.2.0-2ea44f.svg)](verification/STATUS.md)

[Features](#features) · [Getting started](#getting-started) · [How it works](#how-it-works) · [Compatibility](#compatibility-and-limitations) · [Privacy](#privacy-and-security) · [Development](#development) · [License](#license)

</div>

> [!TIP]
> Check each answer before you fill, and choose **Lock now** before sharing your browser. Keep your passphrase safe, because it cannot be recovered. See [compatibility and limitations](#compatibility-and-limitations) for what LatchFill supports.

<p align="center">
  <img src="store/screenshots/01-review.png" width="760" alt="The LatchFill review popup listing suggested answers with their reasons">
</p>

<table>
  <tr>
    <td width="50%"><img src="store/screenshots/02-side-panel.png" alt="The side panel beside a filled form, with undo"><p align="center"><sub>Side panel with undo</sub></p></td>
    <td width="50%"><img src="store/screenshots/03-resume-import.png" alt="Choosing details suggested from a resume"><p align="center"><sub>Resume import</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="store/screenshots/04-saved-profiles.png" alt="Saved profiles"><p align="center"><sub>Saved profiles</sub></p></td>
    <td width="50%"><img src="store/screenshots/05-profile-details.png" alt="Profile details"><p align="center"><sub>Profile details</sub></p></td>
  </tr>
</table>

## Features

- **You approve every write.** LatchFill shows the destination origin, the active profile, each value and the reason for it before anything changes on the page. Only confident matches start checked.
- **Explains every suggestion.** Each row says which label, section or autocomplete hint it matched, so you can judge it before you fill.
- **Encrypted local vault.** Profiles are encrypted with Web Crypto (PBKDF2 and AES-GCM) and stored in IndexedDB. There is no account, no backend and no telemetry.
- **Profiles for different roles.** Nine role presets: Student, Job seeker, Working professional, Teacher or professor, Researcher, Business owner, Freelancer, General user and Custom profile. Combine roles to change which sections setup suggests.
- **Resume import.** Pick a PDF in settings and LatchFill suggests details from it. It is read on your device and not stored. Nothing is ticked for you.
- **Side panel.** Keep the review open beside a long form. Scroll, edit the page, scan again and still undo.
- **More than one of everything.** Save several degrees, jobs and projects. When a form asks for one, LatchFill lists them and you pick.
- **Long answers.** Save replies to questions such as "Tell us about yourself" and read them before they go in.
- **Shortcut and dark mode.** Press **Alt+Shift+L** to open the review, or change the keys in Chrome. The interface follows your light or dark setting.
- **Undo.** **Undo unchanged fields** restores verified writes and leaves alone anything you edited afterwards.
- **Protected by default.** Passwords, verification codes, card fields, government identifiers, medical details, consent and other sensitive fields are never filled. Forms about someone else, such as a child or a supervisor, are left alone.
- **Never submits.** LatchFill does not submit, advance a form or accept terms.
- **Minimal permissions.** The production build requests only `activeTab`, `scripting`, `sidePanel` and `storage`. It has no host permissions and no persistent content scripts.

## Getting started

### Requirements

- Node.js 22.23 or later in the 22.x series
- pnpm 10.28.2 (run `corepack enable pnpm` if you use Corepack)
- A desktop Chrome or Chromium browser

### Build and load

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm verify:package
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
3. Pin LatchFill and click its toolbar button on an HTTPS page. Confirm the origin, then cancel. The page should be unchanged.
4. Open **Extension options** to see the profiles page.

### Try it with sample profiles

To skip typing test data, run `pnpm build:samples` and load `apps/extension/.output/chrome-mv3-samples` instead.

- Chrome lists this build as **LatchFill Samples**, with its own separate vault.
- Its settings page shows a **Samples build** label beside the logo. If you don't see that label, you are on the production build, which has no sample buttons.
- Setup offers **Use sample profiles**, which creates the vault with nine fictional people, one per role preset.
- In **Settings**, **Add sample profiles** adds any sample whose nickname is not already in use, up to 20 profiles. It never replaces a saved profile.
- `pnpm dev` shows the same buttons.

The samples live in `fixtures/samples.ts`. They use `sample.example` addresses and phone numbers reserved for fiction. Because they fill any site you review with this build, use it only on test forms. Production builds leave out the samples and both buttons, and `pnpm verify:package` fails if either reaches the package.

## How it works

1. **Invoke.** Click the toolbar button on an HTTPS page. The request is tied to that one top document and expires after two minutes, or ten in the side panel.
2. **Review.** LatchFill scans the page's native inputs and reports eligible fields, protected fields and skipped controls. Each row gets one of four decisions:

   | Decision | Meaning | Starts checked |
   | --- | --- | --- |
   | `ready` | A confident match from the active profile | Yes |
   | `review` | A plausible answer that needs your confirmation | No |
   | `missing` | The profile has no answer for this field | No |
   | `skip` | Protected, unsupported or unsafe to fill | Never |

   **On site** means the extension cannot safely offer an answer for that field.
3. **Fill.** **Fill selected** sends one approved answer at a time to the reviewed document. Before each write, LatchFill checks that the tab, document, origin, profile, element and surrounding headings are unchanged. If a write is missing or uncertain, the rest of the batch stops.
4. **Undo.** While the review is open, **Undo unchanged fields** restores verified writes in reverse order. It does not touch fields that were edited or replaced afterwards, including fields edited back to the inserted text. Closing the review or leaving the document ends undo. Site side effects cannot be reversed.

**Quick setup** lets you enter details for a single review. That profile is discarded when you close or refresh the tab. To keep the profile, choose **Save in vault**. You unlock once per browser session. Use **Lock now** before sharing the browser.

When several profiles exist, the first review on a site starts with a profile picker. Leave **Remember my choice for this site** ticked and that profile opens there next time. The site is stored in the encrypted vault, and **Settings** lists remembered sites so you can forget them. Click the profile name at the top of the popup to switch before you approve a batch. Changing profiles discards selections and scans the original document again. Close a completed batch before you start another review.

**Import from a resume** appears wherever settings shows the profile form. Choose a PDF of up to 5 MB and LatchFill lists what it recognized: contact details, links, degrees, jobs, skills, projects and a summary. Tick the ones that are right, add them to the form, correct them and save. Each row shows what it would replace. Layouts vary, so expect gaps. It reads the first eight pages. Scanned pages, password-protected files and other formats don't work.

<details>
<summary><strong>What the matcher recognises</strong></summary>

<br>

- Common wordings for names, email, phone, address, employer, job title and website. This includes labels made of alternatives, such as "Town / City", and labels that start with "Your".
- Standard autocomplete hints such as `given-name` or `postal-code`, when they agree with the label. Labels that exactly repeat a known autocomplete token also work.
- These fields always start unchecked:
  - fields labelled only by placeholder text, `aria-label` or `aria-labelledby`;
  - fields with help text (`aria-describedby`);
  - fields whose placeholder only shows an example answer.
- School and college questions such as "10th percentage", "Branch", "CGPA (out of 10)" and "College name". Under an education heading, exact answers start checked. Without one they start unchecked.
- Experience in months or years. Months that are not whole years are offered as completed or decimal years, and you choose.
- First and last name taken from your full name, for review only, when you haven't saved them separately.
- Degrees, jobs and projects. With more than one saved, the main one is offered unchecked beside a list of the others. "Previous employer" uses only your earlier jobs.
- Long answers, when the question has the same words or the same common topic, such as an introduction, a cover letter or your reasons for applying. Other large text boxes list your saved answers without picking one.
- Custom details, when the form asks in the same words. "Expected CTC" matches "Expected salary", but "Notice" does not match "Notice period". They always start unchecked.
- Number boxes take digits only. Yes/No and other option buttons are answered only by a saved custom detail that matches one option. Undo cannot clear a chosen button.

</details>

<details>
<summary><strong>Choosing between answers, one-time answers and remembered fields</strong></summary>

<br>

- When a form asks for **Email** or **City** and the profile has several possible answers, use **Choose a saved answer** in that row. Check the row and click **Fill selected** after reviewing it. Changing the answer clears its checkbox.
- **Enter once** and **Choose answer** let you type an answer for this review only. With a saved profile you can also choose **Save to profile and use**, which shows the value it replaces.
- On supported low-risk text questions, **Choose answer** offers a one-time value or a skip. With an unlocked profile, **Save and use** saves a named custom detail.
- **Remember this field on this form** is a separate opt-in for complete forms that can be told apart from others. Remembered suggestions start unchecked. Revoke them under **Switch profile**.
- Protected fields have no override.

</details>

<details>
<summary><strong>Addresses, states and countries</strong></summary>

<br>

- **Address Level 2** offers city choices, and **Address Level 1** offers a state or province for you to confirm.
- For two-letter country fields, the matcher uses a saved country code or an English country name.
- A native state or country dropdown is filled only if one option matches and the list starts with an empty prompt such as "Select state", "--" or "Choose...".
  - The exact saved name wins.
  - Otherwise, one option may name the same place differently, such as "USA", "United States of America", "IL", "Illinois (IL)" or "IL - Illinois".
- State codes are used only for the United States, Canada and Australia, and only for the saved country.
- Street addresses use the saved first line. Confirm it before filling.

</details>

<details>
<summary><strong>Dates of birth</strong></summary>

<br>

Save a date of birth with the date picker in **Basic details**. Native dates, birth date dropdowns, typed birth dates and skills text areas all start unchecked.

- **Dropdowns.** A dropdown can offer an exact `YYYY-MM-DD` date, or a day, month or year that is clearly identified. Options such as "7", "07", "7th", "Mar", "MAR", "March", "3" or "03 - March" are supported.
- **Grouping.** Day, month and year dropdowns can be grouped by any one of these:
  - a legend;
  - a heading right before them;
  - one shared "Date of birth" label;
  - one "Date of birth" text cell beside them.
- **Placeholders.** A first option worded like "Month" may carry a filler value such as `0`. A dropdown labelled only "Date of birth" is read from its options.
- **Typed dates.** A typed date is filled only when the field states its format, such as a `DD/MM/YYYY` placeholder or "Date of birth (YYYY-MM-DD)". Without a stated format, or with only an example date, it stays blank.
- **Ambiguity.** Ambiguous options stay blank.

</details>

<details>
<summary><strong>Education</strong></summary>

<br>

- Class 10 and 12 percentages and individual semester records for one program are supported.
- Grade conversions, mismatched scales and unknown semesters are left blank. LatchFill never converts a CGPA to a percentage or substitutes a newer semester.
- The graduation-year selector needs an empty placeholder and exactly one enabled option that matches.
- Replacing a dropdown's options makes the reviewed control invalid.

</details>

<details>
<summary><strong>Checkout, card and sign-in forms</strong></summary>

<br>

- **Checkout forms.** On checkout and other forms with card fields, LatchFill can offer contact, address and other non-card answers. These answers always start unchecked. Card and payment wording in the page title, form headings or buttons does not block the whole form.
- **What stays protected.** Card fields stay protected. So does any field whose own label, legend or nearest heading names a card or payment section, such as "Payment method".
- **Passwords.** A password field protects the whole form. This applies whether the password sits inside the form or is linked to it from elsewhere with the HTML `form` attribute. Controls outside any form are treated as one group.
- **Date of birth exception.** Your own date of birth is still offered, unchecked, in a form with a password field. A sign-in heading, title or button on the form removes this exception.

</details>

<details>
<summary><strong>Forms about someone else</strong></summary>

<br>

LatchFill does not offer your answers for someone else.

- **Family.** A form stays protected if its labels, legends, headings or form name refer to a child, parent, spouse, sibling or other family member. Family words in the page title count too.
- **Other roles.** Words such as supervisor, co-applicant, referee, recipient and friend count only when they appear inside the form.
- **Unfamiliar sections.** Under a heading such as "References", "Passenger 2" or "Skipper", an answer may still be offered, but it starts unchecked and shows the heading so you can decide. Bold or larger text used as a heading counts too. The same applies when a form asks the same question twice.
- **Heading checks.** Before each write and undo, LatchFill checks that the headings around the field have not changed since the review. If the page renames a section, for example from "Applicant details" to "Child details" or to another person's name, nothing is written.

</details>

<details>
<summary><strong>Accessibility</strong></summary>

<br>

- **Keyboard.** Toggle checkboxes with Space, dismiss an answer draft with Escape and activate buttons with Enter.
- **Hiding answers.** **Hide answers** masks the review and lets you reveal answers one at a time.
- **Testing.** The browser checks cover narrow layouts with CSS zoom. Manual Chrome zoom and assistive technology checks are still pending.

</details>

## Compatibility and limitations

| | Status |
| --- | --- |
| **Browsers** | Desktop Chrome with Manifest V3. Tested in Google Chrome 159 and Brave 159 on Linux. Windows and macOS have not been tested yet. |
| **Pages** | HTTPS pages only. Only the top-level document is reviewed, so forms inside frames are ignored. `http:`, `chrome://` and `about:` pages show **No form connected**. Incognito is not allowed. |
| **Controls** | Native text, number and date inputs, `select`, `textarea` and radio buttons. Checkboxes, custom-built dropdowns, date pickers and rich text editors are left for you to fill by hand. |
| **Language** | Labels are matched in English. |
| **Education** | Several degrees per profile. Semester results belong to one program. |
| **Sync** | None. The vault stays in one browser profile. Use an encrypted backup to move it. |

**Benchmark results** (`pnpm bench --strict`, 14 scenario pages, latest run on 2026-12-22):

| Measure | Result |
| --- | --- |
| Fields that should be filled | 223 of 224 correct: 62 pre-checked, 161 after you tick them |
| Wrong or unsafe answers | 0 |
| Fields that must stay untouched | 154 of 154 unchanged. 21 of them had an unchecked offer with a warning about the section |
| Undo | 220 of 220 verified writes restored. Chosen buttons are not undone |

The one failure is a page that rewrites a phone number after it is filled. LatchFill treats that write as uncertain and stops the batch, as designed.

**Synthetic evaluation** (`pnpm eval`, 137 invented forms and 12 invented people, 2026-12-22): 364 answers started checked and none was wrong. 364 of 488 answerable fields (74.6%) were pre-checked, 80 more were correct after a tick and 44 were not offered. The forms and the expected answers were written by the same automated process, not by independent people, so these counts do not predict accuracy on real sites.

**Known limits.**

- Testing so far is automated: an [automated code review](verification/AUTOMATED_REVIEW.md), a simulated walkthrough and the synthetic evaluation. There has been no independent security audit or user study.
- Chrome's own zoom and screen readers have not been checked by hand.
- One section about someone else, such as "Emergency contact" or "Supervisor", protects the whole form, so your own fields there stay blank too.
- A single unfamiliar heading over a whole form is treated as the form's title, so answers under it can start checked.
- LatchFill will not work on every site. Check each answer before you fill.

## Privacy and security

> [!WARNING]
> Websites can read an approved answer as soon as LatchFill inserts it, even before you submit. Undo cannot withdraw information the site has already received.

- **Local only.** There is no server, account, analytics or remote code. Each scan runs only when you click the toolbar button.
- **Encrypted vault.** The vault stores one encrypted record in IndexedDB. Each update checks the previously read record inside the write transaction. The newest review or settings tab holds exclusive access. Opening another view discards the old preview and any unsaved changes.
- **Session unlock.** Unlocking or creating a vault keeps the derived AES key bytes in the extension's [memory-only session storage](https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas). The passphrase, profiles and approvals never go there. Each view authenticates the latest encrypted record.
- **No idle lock.** Anyone using the same browser profile can reopen saved answers until you choose **Lock now** or quit the browser. Closing a window can leave the browser running. Extension reloads, updates, passphrase changes and reset also end the unlock.
- **Backup and restore.** In **Settings**, open **Vault and backup**. From there you can:
  - download the encrypted record;
  - verify a backup of up to 4 MiB;
  - restore into empty storage;
  - change the passphrase.

  After **Restore verified backup**, any earlier unlock ends and settings opens the restored profiles with the passphrase you used to verify the file. Keep the original passphrase for older backups.
- **Backup reminder.** Settings reminds you when no backup exists, or when the last one is over a month old and the profiles have changed. It can wait two weeks.
- **Reset.** Reset requires typing `RESET`. It does not touch copies saved outside the extension.
- **Profiles.** **Settings** opens a full tab with a summary card for each profile. Open a card to view, edit, duplicate or delete its details. A duplicate starts without remembered sites or fields. **Back to profiles** or Escape returns to the cards. Deleting a profile changes only the local encrypted vault. Switching profiles cancels pending approvals, and a missing answer is never borrowed from another profile.

The [privacy policy](PRIVACY.md) covers local storage, unlocking, backups and deletion in full. The policy, the license and the third-party notices also open offline from **Extension options**, even while the vault is locked.

**Reporting a vulnerability.** Please don't open a public issue. Use [private vulnerability reporting](https://github.com/ayushchandrapatel7051/LatchFill/security/advisories/new) instead, and describe the problem with fictional data. The [security policy](SECURITY.md) explains what to include and what counts as a vulnerability.

## Development

### Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs the extension in development mode, with sample buttons |
| `pnpm check` | Type-checks the project and compiles the matcher without browser or Node globals |
| `pnpm test` | Runs the Vitest unit tests |
| `pnpm build` | Builds the production extension |
| `pnpm build:samples` | Builds **LatchFill Samples** with fictional profiles |
| `pnpm verify:package` | Builds the ZIP and inspects its manifest, permissions, entry points, bundled documents and PDF reader |
| `pnpm test:e2e` | Runs the full browser suite (needs `CHROMIUM_PATH`) |
| `pnpm test:fixture` | Builds and tests the F01 practice build |
| `pnpm bench` | Runs the form benchmark |
| `pnpm eval` | Runs the frozen synthetic evaluation (needs `CHROMIUM_PATH`) |
| `pnpm test:people` | Walks 12 invented people through the pilot tasks in the real popup (needs `CHROMIUM_PATH`) |
| `pnpm test:corpus` | Prints matcher accuracy and timing for each synthetic form family |
| `pnpm test:latency` | Measures scan latency in the packaged build |

Only the production build counts for permission checks. The package check does not exercise Chrome's toolbar grant or measure network traffic.

### Project structure

```text
apps/extension/       WXT extension: toolbar popup, service worker and settings page
packages/adapter/     Page scanner, write path and target binding (runs in an isolated world)
packages/contracts/   Shared data types and runtime validation, with no browser side effects
packages/matcher/     Pure decision policy, with no DOM, network, storage or Chrome access
packages/profiles/    Profile model, role presets and setup
packages/vault/       Encrypted vault codec, schema and repository
fixtures/             Fictional forms, profiles and the evaluation corpus
tests/                Unit tests, browser suites (e2e/), the form benchmark (bench/) and the evaluation (eval/)
scripts/              Package and manifest verification
store/                Chrome Web Store screenshots taken with fictional data
verification/         Release assessment and evaluation results
```

### Browser tests

With a Chromium-based browser that can load extensions installed, pass its path:

```sh
CHROMIUM_PATH=/usr/bin/brave-browser pnpm test:e2e
```

- **Setup.** The suite unpacks a fresh ZIP into a temporary directory, starts a disposable browser profile, checks worker registration and opens both pages directly.
- **Review flow.** It triggers the toolbar action through the Chromium debugging protocol on an intercepted HTTPS fixture. It checks that only one review owns the page, then replaces the document on the same origin.
- **Network.** Outside HTTP(S) requests are blocked and counted.
- **Not covered.** A physical toolbar click and a full network audit remain separate checks.

**Release lifecycle check.** `tests/e2e/lifecycle.mjs` installs a candidate build in a clean profile and checks pages that should not be reviewed. It then creates a vault with a previous build, updates in place to the candidate and unlocks the same profile. Finally it uninstalls and confirms that a reinstall starts empty. Instructions for preparing both builds are at the top of the file. It needs a browser that supports `Extensions.loadUnpacked`, such as Google Chrome 134 or later.

**F01 practice build.** The suite also builds a separate ZIP under `apps/extension/.fixture-output`. Only this test build supplies fictional answers, and only for the intercepted `https://placement.example` origin. The production build starts with an empty temporary profile. Previewing answers and changing checkboxes leave the page untouched. Approval expires after 30 seconds or when the review ends, whichever comes first. F01 expects three approved writes, one unresolved aggregate, one protected one-time code and zero submissions. Editing one answer before undo must keep that edit and restore only the other two.

### Form benchmark

`tests/bench/pages` holds plain HTML scenario pages covering:

- dates of birth, as dropdowns and typed dates;
- names, email and phone;
- addresses, as text and dropdowns;
- work and education;
- everyday job and college questions, number boxes and option buttons;
- label layouts;
- an Indian admission form and a framework-controlled form;
- forms about other people and unfamiliar section headings;
- protected traps;
- unseen wordings.

Every control carries `data-expect` with the value it should end up with, or an empty value when it must be left alone. Three fictional profiles in `tests/bench/profiles.ts` supply the answers.

```sh
CHROMIUM_PATH=/usr/bin/brave-browser pnpm bench             # all pages
CHROMIUM_PATH=/usr/bin/brave-browser pnpm bench dob-select  # one page
pnpm bench --strict                                          # fail on anything not correct or marked data-known
pnpm bench --json out.json                                   # save results
pnpm bench --compare out.json                                # compare with saved results
```

The runner serves each page at `https://bench.example/` and runs the real scanner in an isolated world, followed by the real matcher. It approves every answer offered, writes it through the real write path and compares the result. Any wrong or unsafe result fails the run.

The report counts:

- answers that started checked;
- answers that needed a tick;
- misses;
- failed writes;
- wrong values;
- anything offered for a field that must stay untouched.

`pnpm test:e2e` ends with `pnpm bench --strict`. The benchmark does not use the toolbar popup.

### Evaluation

`pnpm test:corpus` prints raw counts and matcher timing for each synthetic form family. The frozen input and its checksum live in `fixtures/families.json` and `fixtures/families.sha256`.

- **Results.** `verification/corpus.csv` covers decision logic only. A missed suggestion is counted in the report. An incorrect preselection also fails the safety test. F10 tests interrupted browser writes and backup recovery in disposable contexts.
- **Size.** There are 20 development families and 10 held-out families. In the latest run, every answerable field started checked with the right value: 27 of 27 in development and 31 of 31 held out. There were no mistakes across all 110 fields.
- **Whole-page evaluation.** `pnpm eval` turns the 137 forms in `fixtures/evaluation` into pages and runs them through the real scanner, matcher, writes and undo. A checksum freezes the forms and answers. Do not tune the matcher on them. Independently labelled forms are still needed before quoting precision.

## Contributing

- **Use fictional data only.** Keep real personal details, keys, answers and sensitive URLs out of code, fixtures, logs, screenshots and issues.
- **Run the checks.** Run `pnpm check`, `pnpm test` and `pnpm build` before opening a pull request. Run `pnpm test:e2e` when you change browser behavior.
- **Add regression tests.** Cover changed behavior, including a case where LatchFill should refuse or leave a field blank.
- **Keep permissions minimal.** Don't add permissions beyond `activeTab`, `scripting`, `sidePanel` and `storage`, and don't add telemetry or remote code.
- **Update the notices.** When you change dependencies, review the production bundle for new libraries and generated helpers. Then update [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) with the versions, copyright statements and license texts. The package check compares the bundled documents with their sources and checks the versions of known dependencies.

## License

LatchFill is released under the [MIT License](LICENSE). Copyright © 2026 LatchFill contributors.

The extension bundles third-party code, including React, React DOM and Scheduler. Their licenses are reproduced in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
