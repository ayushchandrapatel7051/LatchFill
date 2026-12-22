# Security policy

LatchFill fills web forms with personal details, so safety problems matter. Thank you for reporting them privately.

## Reporting a vulnerability

**Please do not open a public issue for a security problem.** Use GitHub's private vulnerability reporting instead:

1. Open the [Security tab](https://github.com/ayushchandrapatel7051/LatchFill/security) of this repository.
2. Choose **Report a vulnerability**, or go straight to the [private report form](https://github.com/ayushchandrapatel7051/LatchFill/security/advisories/new).
3. Describe the problem and how to reproduce it. Only the maintainer and the people they invite can see the report.

Include:

- the LatchFill version or commit, the browser and its version, and the operating system;
- the steps to reproduce, ideally with a minimal HTML test page;
- what happened and what should have happened.

**Use fictional data only.** Do not include real names, contact details, passphrases, vault backups, private form URLs or screenshots of real profiles. The project's sample profiles and test pages are enough to show most problems.

## What counts as a security problem

Please report anything that lets LatchFill:

- write an answer into the wrong page, the wrong field or a form about someone else;
- fill a protected field, such as a password, verification code, card, government identifier, medical detail or consent;
- submit a form, advance a form or accept terms;
- write without your approval, or after the page changed since the review;
- send profile data, passphrases or keys anywhere other than the field you approved;
- expose vault contents without the passphrase, or keep them unlocked after they should be locked;
- lose saved data, or undo a field you edited afterwards;
- gain permissions or site access beyond `activeTab`, `scripting`, `sidePanel` and `storage`.

### Expected behavior, not a vulnerability

- A website can read an answer as soon as LatchFill inserts it, before you submit. This is documented in the [privacy policy](PRIVACY.md).
- Anyone using the same unlocked browser profile can open saved answers until you choose **Lock now** or quit the browser. There is no idle lock.
- The **Samples** and F01 practice builds contain fictional answers by design. They are for testing only.

## Supported versions

The latest commit on `main` receives fixes. LatchFill has had an [automated review](verification/AUTOMATED_REVIEW.md), not an independent security audit.

| Version | Supported |
| --- | --- |
| 0.1.x (latest `main`) | Yes |
| Earlier commits | No |

## What happens next

The maintainer will reply in the private report, work on a fix and publish a security advisory once a fixed version is available. Credit is given in the advisory unless you ask to stay anonymous.
