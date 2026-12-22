# Automated review, simulated walkthrough and synthetic evaluation

**2026-12-22. None of this was done by independent people.** One automated process read the code, wrote the test forms and their answers, and ran the checks. The project's independent human review, participant pilot and independently labelled evaluation are still open.

## 1. Code review

Covered the vault, session unlock, permissions, scanning, write and undo checks, mappings, backup and restore, package contents and dependencies. Every finding below was reproduced in a browser unless it says otherwise.

| # | Severity | Finding | State |
| --- | --- | --- | --- |
| 1 | **High** | Name, email and phone started checked under headings about someone else that were not in the word list, such as "References", "Passenger 2", "Patient details" or "Skipper". Bold or enlarged text used as a heading was not read at all, so even a styled "Child details" was missed. | Fixed |
| 2 | Medium | A form that asked for a full name twice, with nothing to tell the two people apart, had both checked. | Fixed |
| 3 | Low | A phone number saved with its country code started checked beside a separate country code picker. | Fixed |
| 4 | Low | A password field inside a web component's shadow root is not seen, so an email beside it can start checked. | Open |
| 5 | Low | Card fields inside a payment provider's frame are not seen, so contact fields on that form can start checked. | Open |
| 6 | Low | A single unfamiliar heading over a whole form is read as the form's title. "Skipper" as the only heading still allows checked answers. | Open |
| 7 | Low | The passphrase rule checks length only (12 characters), so a weak phrase is accepted. Found by reading the code. | Open |
| 8 | Info | There is no idle lock. The vault stays open until Lock now or the browser quits. This is documented in the README and the privacy policy. | Owner decision |
| 9 | Info | One section about another person protects the whole form, and the word list also matches "taxi" as "tax". Both leave fields blank and never fill a wrong answer. | Open |

**Fix for 1 to 3.** The scanner reads real and visual headings, repeated questions and country code pickers. The matcher then leaves the answer unchecked and says why. Family and guardian wording in a visual heading protects the field. A changed visual heading stops the write. Covered by the `sections` benchmark page, unit tests and a packaged browser test.

**No problem found in:** encryption parameters, unique IVs and tamper checks; refusal of a wrong passphrase; atomic vault updates; access to the session key from web pages; plain text in storage; the three permissions; outside network requests; writes after navigation, replaced controls or changed headings; submission.

This was not a cryptographic audit or a penetration test, and the reviewer was not independent of the code it changed.

## 2. Simulated walkthrough

`pnpm test:people` gives each of 12 invented people a fresh browser and the production ZIP. Each one types a profile into settings, creates a vault and uses the real toolbar popup.

| Task | Result |
| --- | --- |
| Register for the workshop, leaving unknown answers blank | 12 of 12, with nothing written before approval |
| Edit one answer on the page, then undo | 12 of 12 kept the edit and cleared the rest |
| Give the semester four result, never another semester | 12 of 12, blank for people without that record |
| Fill for "Dev" from a second profile | 12 of 12, with no answer from the first profile shown |
| Lock, refuse a wrong passphrase, unlock again | 12 of 12 |
| Submissions, outside requests, plain text in storage | 0 |

It gives no completion times, comprehension, comfort or accessibility results. It must not be counted towards the 10 to 15 participants in the pilot plan or the 30% time-saving target.

## 3. Synthetic evaluation

137 invented forms, 12 invented people and 667 fields, run through the real scanner, matcher, writes and undo with `pnpm eval`. The forms, the answers and the fixed code were frozen before the first run. The code changed twice afterwards, for a missed label layout and for speed, both found by other tests. The final run matched the first on every field.

| Measure | Before the fix (`86581f9`) | After the fix |
| --- | --- | --- |
| Pre-checked answers | 403 | 364 |
| Wrong pre-checked answers | **19** | **0** |
| Answerable fields pre-checked correctly | 384 of 488 (78.7%) | 364 of 488 (74.6%) |
| Correct after a tick | 57 | 77 |
| Not offered | 47 | 47 |
| Unneeded offers, unchecked | 7 | 26 |
| Verified writes undone | 441 of 441 | 441 of 441 |

- **Coverage is just below the 75% goal.** 38 of the 47 missed fields were protected, mostly because another section of the form named another person.
- **Limits.** The author of the forms had read the matcher and had just fixed finding 1, so the forms probably favor it. They are simple English pages without scripts. Zero mistakes here does not mean zero on real sites. Do not quote this as a precision figure.

## What independent people could add

1. An independent reviewer who did not write the code.
2. A consented pilot with fictional data.
3. New forms collected and labelled by someone else.
