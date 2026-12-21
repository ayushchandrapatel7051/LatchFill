# LatchFill

A desktop Chrome extension for reviewing saved answers before filling forms.

[Review answers](store/screenshots/01-review.png) · [Undo a fill](store/screenshots/02-undo.png) · [Choose a profile](store/screenshots/03-choose-profile.png) · [Saved profiles](store/screenshots/04-saved-profiles.png) · [Profile details](store/screenshots/05-profile-details.png)

This prototype is for fictional data. See the [release assessment](verification/STATUS.md) for the known limitations and remaining review and pilot work.

Use the toolbar on an HTTPS page to review its origin. The request expires after two minutes and is tied to one top document. The review reports eligible native inputs, protected fields and skips. Use **Quick setup** to enter fictional details for one review. Closing or refreshing the tab discards the profile. The matcher recognises common wordings for names, email, phone, address, employer, job title and website, including labels made of alternatives such as "Town / City" and a leading "Your". Standard autocomplete hints such as `given-name` or `postal-code` count when they agree with the label. A field labelled only by placeholder text, an `aria-label` or `aria-labelledby` starts unchecked, and so does a field with help text (`aria-describedby`) or a placeholder that only shows an example answer. Custom details require manual selection. Choose **Save in vault** separately to persist a test profile. Unlock once per browser session. Use **Lock now** before sharing the browser.

## Privacy and licensing

Websites can read approved answers as soon as LatchFill inserts them, even before submission. Undo cannot withdraw information the site already received. See the [privacy policy](https://github.com/ayushchandrapatel7051/LatchFill/blob/main/PRIVACY.md) for local storage, unlocking, backups and deletion.

LatchFill uses the [MIT license](LICENSE). The [third-party notices](THIRD_PARTY_NOTICES.txt) cover code included in the extension. All three documents open offline from **Extension options**, even with the vault locked.

## Build and load

Use Node.js 22.23 or later in the 22.x series and pnpm 10.28.2. With Corepack installed, run `corepack enable pnpm` first.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm verify:package
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`. Pin LatchFill and click its toolbar button. Confirm the origin and cancel without changing the original page. Open **Extension options** to check the profiles page.

Use `pnpm dev` for local UI development. Only the production build is intended for permission checks. The package check creates a ZIP and inspects its manifest and entry points. It does not exercise Chrome's toolbar grant or measure network traffic.

When changing dependencies, review the production bundle for new libraries and generated helpers. Update the notices with the applicable versions, copyright statements and license texts. The package check compares the offline documents with their sources and checks the versions of the currently identified dependencies.

## Code boundaries

- `apps/extension` connects the toolbar worker and React pages.
- `packages/contracts` defines shared data without browser side effects.
- `packages/matcher` handles decision policy. A separate compiler check excludes browser and Node globals.
- `tests` covers decisions and rejection of unsafe manifests.
- `scripts` checks packaged output. Production requests only `activeTab`, `scripting` and `storage`.

## Sample profiles (local testing only)

To skip typing test data, run `pnpm build:samples` and load `apps/extension/.output/chrome-mv3-samples` instead. Chrome lists this build as **LatchFill Samples**, with its own separate vault. Its settings page shows a **Samples build** label beside the logo. Without that label, you are on the production build, which has no sample buttons. Setup offers **Use sample profiles** to create the vault with nine fictional people, one for each role preset. In **Settings**, **Add sample profiles** adds any sample whose nickname is not already in use, up to 20 profiles. It never replaces a saved profile. `pnpm dev` shows the same buttons.

The samples live in `fixtures/samples.ts`. They use `sample.example` addresses and phone numbers reserved for fiction. They fill any site you review with this build, so use it only on test forms. Production builds leave out the samples and both buttons, and `pnpm verify:package` fails if either reaches the package.

## Browser smoke test

With an extension-capable Chromium executable installed, run the following command using its path.

```sh
CHROMIUM_PATH=/usr/bin/brave-browser pnpm test:e2e
```

The test unpacks a fresh ZIP into a temporary directory, starts a disposable browser profile, checks worker registration and opens both pages directly. It invokes the action via the Chromium debugging protocol on an intercepted HTTPS fixture, checks exclusive review ownership and replaces the document on the same origin. External HTTP(S) requests intercepted during the test are blocked and counted. A physical toolbar click and full network audit remain separate checks.

## F01 practice build

The browser suite also builds a separate ZIP under `apps/extension/.fixture-output`. Only this test build supplies fictional answers, restricted to the intercepted `https://placement.example` origin. The production build starts with an empty temporary profile. Previewing answers and changing checkboxes leave the page untouched.

In the F01 build, **Fill selected** sends one approved answer at a time to the captured document. Approval expires after 30 seconds or when the review ends, whichever comes first. A missing or uncertain result stops the batch. Check the site before starting another review. Websites can read or act on inserted answers immediately.

**Undo unchanged fields** restores verified writes in reverse order while the review is open. It leaves edited or replaced inputs alone, including observed edits back to the inserted text. Closing the review or leaving the document ends undo. Site side effects cannot be reversed.

## Vault prototype

Use fictional data only. The local codec validates the current profile fields and a compact, versioned JSON envelope. Run the browser suite to test the codec against browser Web Crypto. The prototype has not received independent security review.

The vault stores one encrypted record in IndexedDB. Each update checks the previously read encrypted record inside the write transaction. The newest review or settings tab holds exclusive access. Opening another view discards the old preview and any unsaved changes. Closing the popup ends undo. Each form review expires after two minutes.

Unlocking or creating a vault keeps the derived AES key bytes in the extension’s [memory-only browser session storage](https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas). The passphrase, profiles and approvals stay out of that storage. Each view authenticates the latest encrypted record. There is no idle lock. Anyone using the same browser profile can reopen saved answers until you choose **Lock now** or quit the browser. Closing a window can leave the browser running. Extension reloads, updates, passphrase changes and reset also end the unlock. Restoring a backup ends any earlier unlock, then opens the restored vault using the backup passphrase you entered to verify it.

Choose **Settings** in the popup, then **Vault and backup** to download the encrypted record, verify a compact backup up to 4 MiB, restore into empty storage or change a passphrase. After **Restore verified backup**, settings shows the restored profiles. Keep the original passphrase for older backups. Reset requires typing `RESET` and leaves external copies untouched.

When several profiles exist, each review starts with a profile picker. Choose **Switch profile** in the bottom bar to return to the picker before approving a batch. **Settings** opens a full tab with a summary card for each profile. Click a card or press Enter on it to view all its saved details, edit it or delete it. **Back to profiles** or Escape returns to the cards. Changing profiles discards selections and scans the original document again. A completed batch must be closed before starting another review. Deleting a profile changes only the local encrypted vault.

When a form asks for **Email** or **City** and the profile has several possible answers, use **Choose a saved answer** in that row. Check the row and click **Fill selected** after reviewing it. Changing the answer clears its checkbox. **Enter once** lets you supply a one-time answer for supported contact and address fields without saving it. **On site** means the extension cannot safely offer an answer for that field.

On checkout and other forms with card fields, LatchFill can offer contact, address and other non-card answers. Card and payment wording in the page title, form headings or buttons no longer blocks the whole form. These answers always start unchecked. Card fields stay protected, and so does any field whose own label, legend or nearest heading names a card or payment section, such as "Payment method". A password field protects the whole form, whether it sits inside the form or is linked to it from elsewhere with the HTML `form` attribute. Controls outside any form are treated as one group. The one exception is your own date of birth: it is offered, unchecked, even in a form with a password field, unless a sign-in heading, title or button marks the form. Labels that exactly repeat known autocomplete tokens also work.

LatchFill does not offer your answers for someone else. A form whose labels, legends, headings or form name refer to a child, parent, spouse, sibling or other family member stays protected. Family words in the page title count too. Supervisors, co-applicants, referees, recipients, friends and similar roles count only inside the form. Before each write and undo, LatchFill checks that the headings around the field have not changed since the review. If the page renames a section, for example from "Applicant details" to "Child details" or to another person's name, nothing is written.

**Address Level 2** offers city choices and **Address Level 1** offers a state or province for confirmation. For two-letter country fields the matcher uses a saved country code or an English country name. Native state and country dropdowns require one matching option and an empty starting prompt such as "Select state", "--" or "Choose...". The exact saved name wins; otherwise one option may name the same place another way, such as "USA", "United States of America", "IL", "Illinois (IL)" or "IL - Illinois". State codes are only used for the United States, Canada and Australia, and only for the saved country. Street addresses use the saved first line. Confirm it before filling.

On supported low-risk text questions, **Choose answer** offers a one-time value or skip. With an unlocked profile, **Save and use** saves a named custom detail. **Remember this field on this form** is a separate opt-in for complete, distinguishable single forms. Remembered suggestions start unchecked. Revoke them under **Switch profile**. Protected fields have no override.

Education supports Class 10 and 12 percentages and individual semester records for one program. The matcher leaves grade conversions, mismatched scales and unknown semesters blank. The F02–F05 unit fixtures also exercise address scope, professional details and volunteer registration.

Use the date picker in **Basic details** to save a date of birth. Native dates, birth date dropdowns, typed birth dates and skills text areas start unchecked. A dropdown can offer an exact YYYY-MM-DD date or a clearly identified day, month or year. Options such as "7", "07", "7th", "Mar", "MAR", "March", "3" or "03 - March" are supported. Day, month and year dropdowns can be grouped by a legend, a heading right before them, one shared "Date of birth" label or one "Date of birth" text cell beside them. A worded first option such as "Month" may carry a filler value such as `0`. A dropdown labelled only "Date of birth" is read from its options. A typed date is filled only when the field states its format, for example a `DD/MM/YYYY` placeholder or "Date of birth (YYYY-MM-DD)". Without a stated format, or with only an example date, it stays blank. Ambiguous options stay blank. The graduation-year selector requires an empty placeholder and a unique compatible enabled option. Option replacement invalidates the reviewed control. F06–F09 browser checks cover changed controls, unsafe fields, native controls and explicit learning.

Keyboard users can toggle checkboxes with Space, dismiss an answer draft with Escape and activate buttons with Enter. **Hide answers** masks the review and permits individual reveals. The browser checks exercise narrow layout with CSS zoom. Manual Chrome zoom and assistive technology checks remain pending.

## Form benchmark

`tests/bench/pages` holds plain HTML scenario pages: date of birth dropdowns and typed dates, names, email and phone, address text and dropdowns, work and education, label layouts, an Indian admission form, a framework-controlled form, protected traps and a page of unseen wordings. Every control carries `data-expect` with the value it should end with, or an empty value when it must be left alone. Two fictional profiles in `tests/bench/profiles.ts` provide the answers.

```sh
CHROMIUM_PATH=/usr/bin/brave-browser pnpm bench             # all pages
CHROMIUM_PATH=/usr/bin/brave-browser pnpm bench dob-select  # one page
pnpm bench --strict   # fail on anything that is not correct or marked data-known
pnpm bench --json out.json / --compare out.json
```

The runner serves each page at `https://bench.example/`, runs the real scanner in an isolated world and the real matcher, approves every answer it offers, writes it through the real write path and compares the result. It counts answers that were pre-checked, answers that need a tick, misses, failed writes, wrong values and anything offered for a field that must stay untouched. Any wrong or unsafe result fails the run. `pnpm test:e2e` ends with `pnpm bench --strict`. This is not the toolbar popup.

## Evaluation

Run `pnpm test:corpus` to print raw counts and matcher timing per synthetic family. The frozen input and checksum live in `fixtures/families.json` and `fixtures/families.sha256`. The report in `verification/corpus.csv` covers decision logic only. A missed suggestion is counted in the report. Incorrect preselection also fails the safety test. F10 exercises interrupted browser writes and backup recovery in disposable contexts.

The current evaluation has 20 development families and 10 held out. There are only 30 preselected holdout answers. Extend the evaluation before quoting precision or beginning a participant pilot. Collect independent labels and fresh families without tuning on this holdout.

See [private verification status](verification/STATUS.md) for the tested build, limitations and open review gates. The prototype is on hold for independent review.
