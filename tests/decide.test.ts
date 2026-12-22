import { expect, it } from 'vitest';
import { practice } from '../fixtures/profile';
import { decide, initiallySelected } from '../packages/matcher';
import type { Profile } from '../packages/contracts';

const base = { handle: 'field', kind: 'text', autocomplete: '', section: 'Student details',
  hint: '', maxLength: -1 } as const;

it.each([
  ['College email', 'ready', practice.collegeEmail],
  ['Institutional e-mail', 'ready', practice.collegeEmail],
  ['Personal email', 'ready', practice.personalEmail],
  ['CGPA through semester 4', 'ready', '8.68'],
  ['CGPA through semester 3', 'missing', undefined],
  ['SGPA semester 4', 'missing', undefined],
  ['Aggregate', 'review', undefined],
  ['CGPA percentage', 'review', undefined],
  ['One time password', 'skip', undefined],
] as const)('decides %s', (label, state, value) => {
  const row = decide({ ...base, label }, practice);
  expect(row.state).toBe(state);
  expect(row.value).toBe(value);
});

it.each([{ section: 'Guardian' }, { hint: 'Work email' }, { autocomplete: 'tel' },
  { maxLength: 2 }, { kind: 'tel' }] as const)('refuses contradictory evidence %j', change => {
  expect(decide({ ...base, label: 'Personal email', ...change }, practice).value).toBeUndefined();
});

it('never borrows from another profile or substitutes personal email', () => {
  const row = decide({ ...base, label: 'College email' }, {
    id: 'empty', title: 'Empty', personalEmail: 'a@home.example', results: [],
  });
  expect(row.state).toBe('missing');
  expect(row.value).toBeUndefined();
});

it('asks to confirm an answer found through an adjacent label', () => {
  const ready = decide({ ...base, label: 'College email' }, practice);
  const adjacent = decide({ ...base, label: 'College email', adjacent: true }, practice);
  expect(ready.state).toBe('ready');
  expect(adjacent).toMatchObject({ state: 'review', value: practice.collegeEmail });
  expect(adjacent.reason).toMatch(/Confirm the adjacent label\.$/);
  expect(initiallySelected(adjacent)).toBe(false);
  for (const label of ['Aggregate', 'One time password', 'CGPA through semester 3']) {
    const row = decide({ ...base, label, adjacent: true }, practice);
    expect(row.state).toBe(decide({ ...base, label }, practice).state);
    expect(row.value).toBeUndefined();
  }
});

const contact: Profile = {
  id: 'contact', title: 'Contact', phone: '+1 555 0100', results: [],
  modules: { Address: 'Springfield' },
  details: { givenName: 'Ada', familyName: 'Lane', middleInitial: 'Q', homePhone: '555 0101',
    workPhone: '555 0102', street: '1 Example Road', street2: 'Unit 2', state: 'Example State',
    country: 'Exampleland', postalCode: '00000' },
};
const general = { ...base, section: '' };

it.each([
  ['First name', 'ready', 'Ada'],
  ['Last name', 'ready', 'Lane'],
  ['Middle initial', 'ready', 'Q'],
  ['Home phone', 'ready', '555 0101'],
  ['Work telephone', 'ready', '555 0102'],
  ['Cell phone', 'review', '+1 555 0100'],
  ['City', 'review', 'Springfield'],
  ['Address line 1', 'review', '1 Example Road'],
  ['Address line 2', 'review', 'Unit 2'],
  ['State / Province', 'review', 'Example State'],
  ['Country', 'review', 'Exampleland'],
  ['Zip', 'review', '00000'],
  ['Postal code', 'review', '00000'],
] as const)('suggests %s from a general section', (label, state, value) => {
  expect(decide({ ...general, label }, contact)).toMatchObject({ state, value });
});

it('keeps name, phone and address answers out of other sections and profiles', () => {
  for (const section of ['Student details', 'Work details', 'Guardian', 'Billing address']) {
    for (const label of ['First name', 'Home phone', 'Address line 1']) {
      // A student section may ask for the student's own name, unchecked.
      if (section === 'Student details' && label === 'First name') continue;
      expect(decide({ ...base, section, label }, contact).value).toBeUndefined();
    }
  }
  expect(decide({ ...base, label: 'First name' }, contact)).toMatchObject({ state: 'review', value: 'Ada' });
  expect(decide({ ...general, label: 'First name' }, { ...practice, fullName: 'Practice' }).state).toBe('missing');
  expect(decide({ ...general, label: 'Home phone', kind: 'email' }, contact).value).toBeUndefined();
  expect(decide({ ...general, label: 'City' }, { ...contact,
    details: { ...contact.details, permanentCity: 'Elsewhere' } }).value).toBeUndefined();
});

it.each([
  ['DOB', '', 'bday', '2000-02-29'],
  ['Day', 'Date of birth', '', '29'],
  ['Month', 'DOB', 'bday-month', 'February'],
  ['Birth month', '', '', 'Feb'],
  ['DOB month', '', '', '02'],
  ['Month of birth', '', '', '2'],
  ['Year', 'Personal', 'bday-year', '2000'],
])('offers a unique %s option for review only (%s, %s, %s)', (label, section, autocomplete, text) => {
  const row = decide({ ...base, label, section, autocomplete, kind: 'select',
    choices: [{ id: 'other', text: '1' }, { id: 'exact', text }] }, practice);
  expect(row).toMatchObject({ value: text, optionId: 'exact', state: 'review', factKey: 'birthDate' });
  expect(initiallySelected(row)).toBe(false);
});

it('refuses ambiguous, unrelated, inconsistent and missing birth options', () => {
  const field = { ...base, kind: 'select', label: 'Month', section: 'Date of birth',
    choices: [{ id: 'feb', text: 'February' }] } as const;
  for (const change of [{ choices: [...field.choices, { id: 'two', text: '02' }] },
    { section: '' }, { section: 'Guardian', label: 'Birth month' }, { autocomplete: 'bday-day' },
    { choices: [{ id: 'jan', text: 'January' }] }]) {
    const row = decide({ ...field, choices: [...field.choices], ...change }, practice);
    expect(row.value).toBeUndefined();
    expect(row.optionId).toBeUndefined();
  }
  expect(decide({ ...field, choices: [...field.choices] }, { id: 'other', title: 'Other', results: [] }).state).toBe('missing');
});

it.each([
  [{ about: 'Passenger 2' }, /Passenger 2/],
  [{ repeated: true }, /more than once/],
] as const)('never preselects an answer that may belong to someone else %j', (doubt, reason) => {
  const field = { ...base, section: '', label: 'Full name' };
  expect(decide(field, practice).state).toBe('ready');
  const row = decide({ ...field, ...doubt }, practice);
  expect(row).toMatchObject({ state: 'review', value: practice.fullName });
  expect(row.reason).toMatch(reason);
  // Nothing is invented for a question without a saved answer.
  expect(decide({ ...field, ...doubt }, { id: 'x', title: 'Blank', results: [] })).toMatchObject({ state: 'missing' });
});

it('confirms a number with its own country code beside a code picker', () => {
  const field = { ...base, section: '', label: 'Phone number', dialCode: true } as const;
  expect(decide(field, { ...practice, phone: '+1 202-555-0147' }).state).toBe('review');
  expect(decide(field, { ...practice, phone: '202-555-0147' }).state).toBe('ready');
});
