# LatchFill Privacy Policy

Effective December 22, 2026 · Desktop Chrome extension

LatchFill helps you review and fill web forms. It matches answers on your device. You can try a temporary profile or save one in an encrypted local vault. No LatchFill account is required.

**When you approve a fill, the website can read and send those answers immediately, even before you submit the form.** Check the site, profile and selected fields first. Undo can restore unchanged fields while the review is open. It cannot recall information the site has already received.

## What the extension reads

When you click the toolbar button, LatchFill checks the active tab and its URL to connect the review to that page. On supported HTTPS pages, it examines the main document for form fields. It reads page and section titles, labels, help text, input attributes, available choices and whether fields are visible, editable or already filled. It uses these details to suggest answers, flag uncertain matches and skip fields.

LatchFill checks the fields again when you fill or undo. It compares inserted values and watches for edits to those fields so it can avoid undoing your changes. It does not scan pages in the background as you browse or build a browsing history.

## What you provide and what stays on your device

You decide which details to enter. These can include a profile nickname, name, birth date, email addresses, phone numbers, addresses, education and work history, grades, professional links, preferences, custom answers and longer written answers. Avoid entering passwords, verification codes, payment information, government identifiers or medical details as answers.

- **Temporary use.** Unsaved answers and review choices are kept in memory for the review. Closing the popup or side panel ends the review and undo. A review expires after two minutes in the popup and ten minutes in the side panel. Answers already inserted on the website may remain there.
- **Resume import.** If you choose a PDF in settings, LatchFill reads its text and links in memory on your device to suggest details. It does not store or send the file, its name or its text. Only the details you tick and then save are kept, in the encrypted vault.
- **Saved profiles.** When you choose to save, LatchFill encrypts your profiles and remembered fields together with AES-256-GCM in your browser profile's local IndexedDB storage. The vault identifier, format, revision, encryption parameters and encrypted record size remain visible. LatchFill does not sync the vault across devices.
- **Remembered fields.** If you choose to remember a mapping, LatchFill stores the site's origin, a fingerprint of the form structure and field position, a reference to the selected custom answer, the date and a format version in the vault. This lets it suggest that answer for the same form and profile later. It does not save the full page URL in the mapping.
- **Remembered sites.** When you have several profiles and leave **Remember my choice for this site** ticked, LatchFill stores the site's origin with that profile in the encrypted vault, so the profile opens there next time. Untick the box to store nothing. Settings lists these sites under **Opens automatically on**, where you can forget each one.
- **Backup reminder.** To remind you about backups, LatchFill stores the vault's random identifier, the revision and date of your last backup, and the date until which you postponed the reminder. This record is not encrypted because it holds none of your answers. Resetting the vault removes it.
- **Unlocking.** LatchFill uses your passphrase locally to derive an encryption key. It does not save your passphrase. After you create, unlock or restore a vault, the derived key stays in Chrome's memory-only extension session storage until you lock the vault, quit the browser, reload or update the extension, change the passphrase, reset the vault or restore another backup. Restoring uses the backup passphrase you entered to verify the file. There is no idle timeout. Anyone using the same browser profile can access unlocked answers. Choose **Lock now** before sharing your device. Closing one window may leave Chrome running.

## Who receives information

LatchFill places the answers you approve into the selected website. The site and scripts running on it can process those answers under the site's own privacy practices. LatchFill does not submit the form. It does not send profile data, browsing activity, page content, passphrases or vault keys to the developer or an analytics service. It has no advertising, telemetry or developer-operated data server. It does not sell user data or use it for tracking or advertising.

LatchFill's use and transfer of information received from Google APIs complies with the Chrome Web Store User Data Policy, including its Limited Use requirements.

## Permissions

- **activeTab** gives temporary access to the tab where you invoke LatchFill.
- **scripting** lets LatchFill inspect the form, insert approved answers, verify the results and undo unchanged entries on that page.
- **sidePanel** lets you keep the review open beside the page. It gives no access to any site.
- **storage** keeps the unlock key in memory for the browser session so you can reopen the popup without entering your passphrase each time. It also keeps the backup reminder record described above.

## Retention, deletion and backups

Saved data stays in your browser profile until you edit or delete it, reset the vault or remove the extension's local data. Use **Profiles** in settings to edit or delete a profile or forget a remembered field or site. Deleting a profile also removes its mappings and sites. Use **Vault and backup** to change the passphrase or reset the local vault.

An exported backup is an encrypted file saved where you choose. LatchFill reads a backup you select locally to verify it or restore it into an empty vault. Changing the passphrase or deleting local data does not change older backups. Protect or delete those copies separately. The developer cannot recover a lost passphrase. Removing local data does not erase information already shared with websites.

## Contact

For general questions, contact the LatchFill maintainer through the [public project on GitHub](https://github.com/ayushchandrapatel7051/LatchFill/issues). Public issues are visible to everyone. Never post personal information, private form URLs, passphrases, backups or sensitive security reports.

To report a security or privacy problem, use [private vulnerability reporting](https://github.com/ayushchandrapatel7051/LatchFill/security/advisories/new) on GitHub. Only the maintainer and people they invite to a report can see it. Describe the problem with fictional data. The [security policy](https://github.com/ayushchandrapatel7051/LatchFill/blob/main/SECURITY.md) explains what to include.

GitHub processes issues and reports under its own privacy policy.
