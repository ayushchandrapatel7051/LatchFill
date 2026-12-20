import { expect, it } from 'vitest';
import { decide, initiallySelected } from '../packages/matcher';
import { validScan } from '../packages/contracts/scan';
import type { Profile } from '../packages/contracts';
import type { Field } from '../packages/contracts/fields';

// Fictional profile with one email and a single current city.
const person: Profile = {
  id: 'p02', title: 'Wording', fullName: 'Rowan Example', phone: '+1 202-555-0188',
  personalEmail: 'rowan@home.example', results: [],
  details: { givenName: 'Rowan', familyName: 'Example', middleInitial: 'Q', street: '1 Test Lane',
    postalCode: '00042', state: 'Testshire', workTitle: 'Analyst' },
  modules: { Address: 'Testville', Employment: 'Example Works', Social: 'https://rowan.example' },
};
const base: Field = { handle: 'field', kind: 'text', label: '', section: '', hint: '', autocomplete: '', maxLength: -1 };
const row = (change: Partial<Field>, profile = person) => decide({ ...base, ...change }, profile);

it.each([
  ['First name', 'given-name', 'ready', 'Rowan'],
  ['Last name', 'family-name', 'ready', 'Example'],
  ['Surname', 'family-name', 'ready', 'Example'],
  ['Full name', 'name', 'ready', 'Rowan Example'],
  ['Phone number', 'tel', 'ready', '+1 202-555-0188'],
  ['Zip', 'postal-code', 'review', '00042'],
  ['Street address', 'address-line1', 'review', '1 Test Lane'],
  ['State', 'address-level1', 'review', 'Testshire'],
  ['City', 'address-level2', 'review', 'Testville'],
  ['Company', 'organization', 'review', 'Example Works'],
])('accepts %s with the agreeing token %s', (label, autocomplete, state, value) => {
  expect(row({ label, autocomplete })).toMatchObject({ state, value });
});

it.each([
  ['First name', 'family-name'],
  ['Last name', 'given-name'],
  ['Phone number', 'email'],
  ['Zip', 'address-level2'],
  ['First name', 'shipping given-name'],
  ['First name', 'constructor'],
  ['First name', '__proto__'],
])('treats %s with the token %s as a conflict', (label, autocomplete) => {
  const result = row({ label, autocomplete });
  expect(result).toMatchObject({ state: 'review', reason: 'Check the field context and format.' });
  expect(result.value).toBeUndefined();
});

it.each([
  ['Name(required)', 'review', 'Rowan Example'],
  ['Customer name:', 'review', 'Rowan Example'],
  ['Email (Optional)', 'ready', 'rowan@home.example'],
  ['E-mail address:', 'ready', 'rowan@home.example'],
  ['Telephone:', 'ready', '+1 202-555-0188'],
  ['Mobile *', 'ready', '+1 202-555-0188'],
  ['Zip code', 'review', '00042'],
  ['Address 1', 'review', '1 Test Lane'],
  ['Job title', 'review', 'Analyst'],
  ['Website', 'review', 'https://rowan.example'],
  ['Middle name', 'missing', undefined],
])('understands the wording %s', (label, state, value) => {
  const result = row({ label });
  expect(result.state).toBe(state);
  expect(result.value).toBe(value);
});

it('still asks which address when several emails are saved', () => {
  const result = row({ label: 'Email address', kind: 'email' }, { ...person, collegeEmail: 'rowan@campus.example' });
  expect(result).toMatchObject({ state: 'review', reason: 'Several email addresses are available.' });
  expect(result.value).toBeUndefined();
});

it('keeps a qualifier that changes the question', () => {
  for (const label of ['Previous email address', 'Guardian name', 'Name of employer', 'Website (if not required)']) {
    expect(row({ label }).value).toBeUndefined();
  }
  expect(row({ label: 'Name', section: 'Guardian' }).value).toBeUndefined();
});

it.each([
  ['First name', 'Enter first name', 'ready'],
  ['Email', 'Your email', 'ready'],
  ['Job title', 'Enter your job title', 'review'],
])('reads the placeholder "%s / %s" as restating the label', (label, hint, state) => {
  expect(row({ label, hint }).state).toBe(state);
  expect(row({ label, hint }).value).toBeDefined();
});

it.each([['First name', 'Enter last name'], ['Email', 'Enter work email'], ['Phone', 'e.g. 555-0100']])(
  'treats the placeholder "%s / %s" as contradicting the label', (label, hint) => {
    expect(row({ label, hint })).toMatchObject({ state: 'review', reason: 'Check the field context and format.' });
  });

it('never preselects a field named only by a placeholder or aria-label', () => {
  const placeholder = row({ label: 'Full name', hint: 'Full name', labelSource: 'placeholder' });
  expect(placeholder).toMatchObject({ state: 'review', value: 'Rowan Example' });
  expect(placeholder.reason).toMatch(/Its only label is placeholder text\.$/);
  expect(initiallySelected(placeholder)).toBe(false);
  const aria = row({ label: 'First name', labelSource: 'aria-label' });
  expect(aria).toMatchObject({ state: 'review', value: 'Rowan' });
  expect(aria.reason).toMatch(/It has no visible label\.$/);
  expect(row({ label: 'One time password', hint: 'One time password', labelSource: 'placeholder' }).state).toBe('skip');
  expect(row({ label: 'Card number', hint: 'Card number', labelSource: 'placeholder' }).state).toBe('skip');
});

it('accepts a weak label source in a scan only on its own', () => {
  const field = { handle: crypto.randomUUID(), kind: 'text', label: 'Full name', section: '', hint: 'Full name',
    autocomplete: '', maxLength: -1 };
  const scan = (extra: object) => ({ fields: [{ ...field, ...extra }], protectedCount: 0, skipped: 0, truncated: false });
  expect(validScan(scan({ labelSource: 'placeholder' }))).toBe(true);
  expect(validScan(scan({ labelSource: 'aria-label' }))).toBe(true);
  for (const extra of [{ labelSource: 'title' }, { labelSource: 'placeholder', adjacent: true },
    { labelSource: 'placeholder', fingerprint: 'a'.repeat(64) }, { labelSource: undefined }]) {
    expect(validScan(scan(extra))).toBe(false);
  }
});
