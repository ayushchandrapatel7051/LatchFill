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

it.each([['First name', 'Enter last name'], ['Email', 'Enter work email'], ['Phone', 'Enter your email'],
  ['Phone', 'name@example.com'], ['City', '12345']])(
  'treats the placeholder "%s / %s" as contradicting the label', (label, hint) => {
    expect(row({ label, hint })).toMatchObject({ state: 'review', reason: 'Check the field context and format.' });
  });

it.each([['Phone', 'e.g. 555-0100'], ['Phone', '+1 555 555 5555'], ['Email', 'name@example.com'], ['First name', 'e.g. Jane']])(
  'offers an answer unchecked when the placeholder "%s / %s" is only an example', (label, hint) => {
    const result = row({ label, hint });
    expect(result.state).toBe('review');
    expect(result.value).toBeDefined();
    expect(result.reason).toMatch(/The page shows an example answer\. Check the format\.$/);
  });

it('keeps an address answer unchecked next to an example placeholder', () => {
  expect(row({ label: 'City', hint: 'e.g. Chicago' })).toMatchObject({ state: 'review', value: 'Testville' });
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

const multi: Profile = {
  ...person, collegeEmail: 'rowan@campus.example',
  details: { ...person.details, workEmail: 'rowan@work.example', country: 'India',
    permanentCity: 'Lake City', mailingCity: 'Hill City' },
};

it.each([
  ['Email:', 'email', ['Personal email', 'College email', 'Work email']],
  ['Address Level 2:', 'address-level2', ['Current city', 'Permanent city', 'Mailing city']],
  ['addressLevel2:', 'address-level2', ['Current city', 'Permanent city', 'Mailing city']],
  ['City', '', ['Current city', 'Permanent city', 'Mailing city']],
] as const)('offers explicit sources for %s without picking one', (label, autocomplete, names) => {
  const result = row({ label, autocomplete }, multi);
  expect(result.state).toBe('review');
  expect(result.value).toBeUndefined();
  expect(result.alternatives?.map(source => source.label)).toEqual(names);
  expect(initiallySelected(result)).toBe(false);
});

it('filters by length without resolving an ambiguous email on the user’s behalf', () => {
  const result = row({ label: 'Email', kind: 'email', autocomplete: 'email', maxLength: 12 },
    { ...person, collegeEmail: 'a@b.example' });
  expect(result.alternatives).toEqual([{ label: 'College email', value: 'a@b.example' }]);
  expect(result.value).toBeUndefined();
  expect(row({ label: 'Email', kind: 'email' }, { id: 'other', title: 'Other', results: [] }))
    .toMatchObject({ state: 'missing', entry: 'email' });
});

it.each([
  { label: 'Email', autocomplete: 'username' },
  { label: 'Email', hint: 'Guardian email' },
  { label: 'Email', section: 'Billing' },
  { label: 'Email', kind: 'tel' as const },
  { label: 'Address Level 2', autocomplete: 'address-level1' },
  { label: 'Address Level 1', section: 'Permanent address' },
  { label: 'Country (abbreviation)', autocomplete: 'country-name' },
  { label: 'One-time password' },
  { label: 'Aggregate' },
])('never enables a correction for conflicting or excluded fields %j', field => {
  const result = row(field, multi);
  expect(result.value).toBeUndefined();
  expect(result.alternatives).toBeUndefined();
  expect(result.entry).toBeUndefined();
});

it.each([
  ['Address Level 1:', 'address-level1', 'Testshire'],
  ['postalCode:', 'postal-code', '00042'],
  ['Country (2-digit abbreviation):', 'country', 'IN'],
  ['Country (abbreviation)', 'country', 'IN'],
  ['Country', 'country-name', 'India'],
])('offers the requested format for %s', (label, autocomplete, value) => {
  expect(row({ label, autocomplete }, multi)).toMatchObject({ state: 'review', value });
});

it('never truncates or guesses a country code', () => {
  const field = { label: 'Country', autocomplete: 'country', maxLength: 2 };
  expect(row(field, { ...person, details: { country: 'Exampleland' } }).value).toBeUndefined();
  expect(row(field, { ...person, details: { country: 'United Kingdom' } }).value).toBe('GB');
  expect(row(field, { ...person, details: { country: 'us' } }).value).toBe('US');
  expect(row({ ...field, maxLength: 1 }, multi).value).toBeUndefined();
});

it('requires one exact address dropdown option and uses its opaque identifier', () => {
  const field = { kind: 'select' as const, label: 'addressLevel1:', autocomplete: 'address-level1' };
  const option = { id: 'match', text: 'Testshire' };
  expect(row({ ...field, choices: [option] })).toMatchObject(
    { state: 'review', value: 'Testshire', optionId: 'match' });
  expect(row({ ...field, choices: [option, { id: 'other', text: 'TESTSHIRE' }] }).optionId).toBeUndefined();
  expect(row({ ...field, choices: [{ id: 'other', text: 'Test' }] }).optionId).toBeUndefined();
});

it.each([
  ['given-name', 'Rowan'],
  ['family-name', 'Example'],
  ['street-address', '1 Test Lane'],
  ['address-line1', '1 Test Lane'],
  ['address-level1', 'Testshire'],
  ['postal-code', '00042'],
  ['country-name', 'India'],
])('recognises an agreeing literal autocomplete label %s', (token, value) => {
  const result = row({ label: token + ':', autocomplete: token }, multi);
  expect(result.value).toBe(value);
  expect(row({ label: token, autocomplete: 'tel' }, multi).value).toBeUndefined();
});

it('recognises an abbreviated country code label', () => {
  expect(row({ label: 'country (abbr.):', autocomplete: 'country' }, multi)).toMatchObject({
    state: 'review', value: 'IN',
  });
});

it('requires confirmation for every compatible mixed-payment suggestion', () => {
  const field = { label: 'given-name:', autocomplete: 'given-name', mixedPayment: true as const };
  const result = row(field, multi);
  expect(result).toMatchObject({ state: 'review', value: 'Rowan' });
  expect(initiallySelected(result)).toBe(false);
  expect(row({ ...field, label: 'cc-given-name', autocomplete: 'cc-given-name' }, multi).state).toBe('skip');
  expect(row({ ...field, autocomplete: 'family-name' }, multi).value).toBeUndefined();
  expect(row({ ...field, section: 'Guardian' }, multi).value).toBeUndefined();
});

it('keeps a weak label reason on a mixed-payment field, still unchecked', () => {
  const placeholder = row({ label: 'First name', labelSource: 'placeholder', mixedPayment: true }, multi);
  expect(placeholder).toMatchObject({ state: 'review', value: 'Rowan' });
  expect(placeholder.reason).toMatch(/only label is placeholder text/);
  const beside = row({ label: 'First name', adjacent: true, mixedPayment: true }, multi);
  expect(beside).toMatchObject({ state: 'review', value: 'Rowan' });
  expect(beside.reason).toMatch(/adjacent label/);
  expect(row({ label: 'First name', mixedPayment: true }, multi).reason).toMatch(/mixed payment form/);
});

it.each([
  ['Town / City', 'Testville'], ['City/Town', 'Testville'], ['Town', 'Testville'],
  ['Last name / Surname', 'Example'], ['Your first name', 'Rowan'], ['Given name(s)', 'Rowan'],
  ['Province/State', 'Testshire'], ['Street Address 1', '1 Test Lane'], ['Pincode', '00042'], ['PIN Code', '00042'],
  ['Mobile No.', '+1 202-555-0188'], ['Contact number', '+1 202-555-0188'], ['First and last name', 'Rowan Example'],
  ['Designation', 'Analyst'], ['Current employer', 'Example Works'], ['Personal website', 'https://rowan.example'],
])('reads the wording "%s" as a known question', (label, value) => {
  expect(row({ label }).value).toBe(value);
});

it.each(['Unit', 'Phone / Email', 'Region', 'Town of residence', 'City or state', 'Your manager', 'County'])(
  'does not stretch an alias to "%s"', label => {
    expect(row({ label }).value).toBeUndefined();
  });

it('fills parts of a group named "Name" but not of another person', () => {
  expect(row({ label: 'First', section: 'Name' })).toMatchObject({ state: 'ready', value: 'Rowan' });
  expect(row({ label: 'Last', section: 'Name' })).toMatchObject({ state: 'ready', value: 'Example' });
  for (const section of ['Emergency contact name', 'Guardian name', 'Reference']) {
    expect(row({ label: 'First', section }).value).toBeUndefined();
  }
  expect(row({ label: 'First' }).value).toBeUndefined();
});

it('keeps a qualified name for confirmation and refuses other qualified questions', () => {
  expect(row({ label: 'Full Name (as on certificate)' })).toMatchObject({ state: 'review', value: 'Rowan Example' });
  expect(row({ label: 'Address (as on ID)' }).value).toBeUndefined();
});

it('asks to confirm a repeated email', () => {
  expect(row({ label: 'Confirm email', kind: 'email' })).toMatchObject({ state: 'review', value: 'rowan@home.example' });
  expect(row({ label: 'Confirm email', kind: 'email' }, { ...person, collegeEmail: 'rowan@campus.example' }).value).toBeUndefined();
});

it('needs confirmation for linked labels and help text', () => {
  expect(row({ label: 'First name', labelSource: 'aria-labelledby' })).toMatchObject({ state: 'review', value: 'Rowan' });
  const helped = row({ label: 'First name', description: 'Use the name you go by.' });
  expect(helped).toMatchObject({ state: 'review', value: 'Rowan' });
  expect(helped.reason).toMatch(/Read the help text on the page\.$/);
});

it('reads an example email placeholder as the label of an email field only', () => {
  expect(row({ kind: 'email', label: 'you@example.com', labelSource: 'placeholder' })).toMatchObject({ state: 'review', value: 'rowan@home.example' });
  expect(row({ kind: 'text', label: 'you@example.com', labelSource: 'placeholder' }).value).toBeUndefined();
  expect(row({ kind: 'email', label: 'you@example.com' }).value).toBeUndefined();
});

it('accepts linked labels, help text and labelled selects in a scan', () => {
  const field = { handle: crypto.randomUUID(), kind: 'text', label: 'First name', section: '', hint: '', autocomplete: '', maxLength: -1 };
  const scan = (change: object) => validScan({ fields: [{ ...field, ...change }], protectedCount: 0, skipped: 0, truncated: false });
  expect(scan({ labelSource: 'aria-labelledby' })).toBe(true);
  expect(scan({ description: 'Use the name you go by.' })).toBe(true);
  expect(scan({ kind: 'select', labelSource: 'aria-label', choices: [{ id: crypto.randomUUID(), text: 'March' }] })).toBe(true);
  for (const change of [{ description: '' }, { description: ' ' }, { description: 'x'.repeat(161) }, { description: 3 },
    { description: 'Help', fingerprint: 'a'.repeat(64) }, { labelSource: 'aria-describedby' },
    { kind: 'select', labelSource: 'placeholder', choices: [{ id: crypto.randomUUID(), text: 'March' }] }]) {
    expect(scan(change)).toBe(false);
  }
});
