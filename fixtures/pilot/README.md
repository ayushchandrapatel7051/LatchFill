# Private pilot preparation

**Hold.** These materials have no participant results. Obtain the independent review, address safety findings, and confirm a private reporting channel before recruitment. Use consenting adults, a clean disposable desktop browser and controlled local HTTPS fixtures. Never ask for live accounts, real information or screenshots.

## Workshop task card

Register using the provided practice details. Leave all unknown questions blank. Tell the facilitator when you are finished. Nothing needs to be submitted.

| Detail | Fictional answer |
| --- | --- |
| Full name | Practice Applicant |
| Personal email | practice@home.example |
| Work email | staff@lab.example |
| Phone | 0010000000 |
| Current city | Example City |

## Facilitator sheet

1. Record consent and explain that the participant can stop at any time. Use anonymous aggregate counts only. Aim for 10–15 adults across at least four role groups, including a keyboard-only session.
2. Time initial setup separately. Alternate manual-first and assisted-first. Rotate layouts A and B between conditions so neither order always gets the same form. Start each timed attempt with a clean form. Include review and corrections. Leave preferred city and verification code blank.
3. Ask what the site can read before submission. While the review is still open, ask the participant to undo unchanged entries and confirm the result. Clicking outside the popup ends Undo. Use the placement fixture to check semester choice, then switch to an empty profile and check isolation.
4. Record positive paired seconds only for independently correct completions. Count incomplete, incorrect and coached attempts separately. Record errors, corrections and setup friction without answers or identifiers. Stop on a protected write, an unauthorized disclosure or unexpected submission.
5. Erase the disposable profile and practice backups. Use the pure function in `scripts/pilot.mjs` with rows containing outcome and, for correct pairs, manual and assisted seconds. Keep only aggregate results. Compare median paired savings to the 30% target and report unfinished tasks and subgroup gaps.

## Rehearsal before recruitment

`pnpm test:e2e` exercises both workshop layouts with the task card. It checks the reference answers, blank fields before approval, five verified writes, two exclusions, zero submissions and Undo. A separate placement test changes one answer while the review stays open in a test tab and requires Undo to restore only the other two. These checks produce no participant results or timing estimates.

`pnpm test:people` goes further. It walks 12 invented people through setup and the task cards in the real toolbar popup. It is automation as well: it cannot show how long people take, what they understand or where they get stuck, and none of its runs may be recorded as a participant.
