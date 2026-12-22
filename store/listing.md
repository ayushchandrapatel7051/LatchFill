# Chrome Web Store listing

Copy these answers into the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) when you submit LatchFill. Recheck each one against the final release candidate and the dashboard's current wording before submitting.

## Package

| Item | Value |
| --- | --- |
| File to upload | `apps/extension/.output/latchfill-0.2.0-chrome.zip` from `pnpm verify:package` |
| Name | LatchFill |
| Version | 0.2.0 |
| Permissions | `activeTab`, `scripting`, `sidePanel`, `storage` |
| Host permissions | None |
| Incognito | Not allowed |

Upload only the production ZIP. Never upload the **Samples** build or the F01 practice build, because both contain fictional answers.

## Store listing tab

**Summary** (from the manifest, 107 of 132 characters)

> Review suggested answers and fill only the fields you approve. Saved profiles are encrypted on your device.

**Description**

> LatchFill fills web forms from your own saved profiles, but only after you have reviewed every answer.
>
> Click the toolbar button on a form. LatchFill lists the answers it can suggest, shows where each one came from and checks only the confident matches. Nothing changes on the page until you choose Fill selected.
>
> Main features:
> • Review before filling: see the website's origin, the active profile, each answer and the reason for it.
> • Profiles for different roles, such as student, job seeker, working professional, teacher, researcher, business owner and freelancer.
> • Resume import: pick a PDF and choose which suggested details to keep. The file is read on your device and never stored.
> • Side panel: keep the review open beside a long form.
> • Several degrees, jobs and projects, plus saved answers to questions such as "Tell us about yourself".
> • Undo: restore the fields LatchFill filled, while keeping anything you edited afterwards.
> • Encrypted local vault: saved profiles are encrypted with a passphrase you choose and stored only in your browser.
> • Encrypted backups that you can verify and restore.
> • Careful by design: passwords, verification codes, payment card fields, government identifiers, medical details and consent boxes are never filled. Forms about someone else, such as a child or a supervisor, are left alone.
> • LatchFill never submits a form, moves to the next step or accepts terms for you.
>
> Privacy: LatchFill has no account, server, analytics or advertising. It reads a page only when you click the toolbar button. Please note that a website can read an answer as soon as it is inserted, even before you submit the form.
>
> LatchFill is an early release. Check each answer before you fill, and use Lock now before sharing your browser.
>
> Source code and security policy: https://github.com/ayushchandrapatel7051/LatchFill

**Category:** Productivity → Workflow & planning (or Tools, if the dashboard's categories differ).

**Language:** English.

**Graphic assets**

| Asset | File | Required |
| --- | --- | --- |
| Store icon, 128 × 128 | `apps/extension/public/icons/128.png` (also in the ZIP) | Yes |
| Screenshots, 1280 × 800 | `store/screenshots/01-review.png` to `05-profile-details.png` | At least one |
| Small promo tile, 440 × 280 | `store/promo/small-tile-440x280.png` | Optional; listings without one are shown after those with one |
| Marquee, 1400 × 560 | Not made | Optional; needed only to be featured |

**Additional fields**

- Homepage URL: https://github.com/ayushchandrapatel7051/LatchFill
- Support URL: https://github.com/ayushchandrapatel7051/LatchFill/issues
- Mature content: No

## Privacy practices tab

**Single purpose**

> LatchFill fills web forms with answers from the user's own saved profiles, only after the user reviews and approves each answer.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `activeTab` | Gives LatchFill temporary access to the tab where the user clicks the toolbar button, so it can review that page's form. It has no access to other tabs and no permanent site access. |
| `scripting` | Runs a script in the invoked tab to read field labels and choices, insert each answer the user approved, verify the result and undo unchanged fields. Nothing runs until the user clicks the toolbar button. |
| `sidePanel` | Lets the user keep the review open beside the form while scrolling. The panel opens only from a button in the toolbar popup, for that one tab, and gives no additional access to any site. |
| `storage` | Keeps the derived vault key in Chrome's memory-only session storage, so the user doesn't have to re-enter the passphrase every time the popup opens. The key is cleared when the user locks the vault or quits Chrome. Profiles are not stored here. |

**Remote code:** No, I am not using remote code. All scripts are bundled in the package, including Mozilla's PDF.js for resume import with its network loaders removed, and the content security policy blocks remote scripts and network connections from extension pages.

**Data usage.** Google requires disclosure even when data stays on the device. Tick the data types that LatchFill handles, using the names in the dashboard:

| Data type | Tick | Why |
| --- | --- | --- |
| Personally identifiable information | Yes | Names, dates of birth, email addresses, phone numbers, postal addresses, education and work history the user saves, enters or imports from a PDF resume |
| Authentication information | Yes | The vault passphrase, which is used only on the device to derive the encryption key and is never stored |
| Website content | Yes | Form labels, headings, choices and page titles that LatchFill reads to match answers |
| User activity | Yes | LatchFill watches the fields it filled for later edits, so that undo does not overwrite them |
| Health information | No | Medical fields are never filled |
| Financial and payment information | No | Card and payment fields are never filled |
| Personal communications | No | |
| Location | No | No GPS or IP location. Postal addresses count as personally identifiable information above. |
| Web history | No | No browsing history is collected or stored |

Then tick all three certifications. They state, in substance, that you:

- do not sell or transfer user data to third parties, outside the approved use cases;
- do not use or transfer user data for purposes unrelated to the single purpose;
- do not use or transfer user data to determine creditworthiness or for lending.

**Privacy policy URL:** https://github.com/ayushchandrapatel7051/LatchFill/blob/main/PRIVACY.md

The policy must stay consistent with these answers. The same text ships offline in the ZIP as `PRIVACY.txt`.

## Distribution tab

- **Visibility:** start with **Private** (trusted testers only) or **Unlisted** (anyone with the link) for a limited first rollout. Switch to **Public** when you are ready.
- **Regions:** all regions, unless you decide otherwise.
- **Pricing:** free.

## Notes for the reviewer

If the dashboard asks for test instructions:

> No account or login is needed. Open any HTTPS page with a form, such as a sign-up or contact form, and click the LatchFill toolbar button. Choose Quick setup to enter a test name and email, then Use once. LatchFill lists the suggested answers. Tick the ones to fill and click Fill selected. Undo unchanged fields restores them. Settings (Extension options) shows saved profiles, the vault, backups, the privacy policy and the licenses.
