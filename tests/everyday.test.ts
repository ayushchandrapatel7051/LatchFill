import { expect, it } from 'vitest';
import { decide } from '../packages/matcher';
import { manualAllowed } from '../packages/matcher/manual';
import { questionKey } from '../packages/matcher/saved';
import { degreeOption, gradePointScale, schoolLevel } from '../packages/matcher/study';
import { tidyLink, validDetail } from '../packages/profiles/details';
import type { Profile } from '../packages/contracts';
import type { Field } from '../packages/contracts/fields';

// Fictional applicant with the details everyday Indian and job forms ask for.
const fact = (label: string, value: string) => ({ id: crypto.randomUUID(), label, value });
const person: Profile = {
  id: 'p03', title: 'Everyday', fullName: 'Rohan Test Mehta', phone: '+1 202-555-0111', personalEmail: 'rohan@home.example',
  details: { school10: '85.00', school12: '81.20', gradYear: '2026', branch: 'Electronics', degree: 'B.Tech', experienceMonths: '24',
    street: '7B Sunrise Road', state: 'Maharashtra', postalCode: '411045', country: 'India', linkedin: 'https://links.example/rohan' },
  modules: { Address: 'Pune', Education: 'Westbrook University' },
  results: [{ semester: 7, metric: 'CGPA', scale: 10, value: '8.26' }, { semester: 8, metric: 'CGPA', scale: 10, value: '8.30' }],
  custom: [fact('Notice period', '30 days'), fact('Expected CTC', '600000'), fact('Willing to relocate', 'Yes'),
    fact('Roll number', 'SAMPLE17'), fact('Shoe size', '9')],
};
const base: Field = { handle: 'f', kind: 'text', label: '', section: '', hint: '', autocomplete: '', maxLength: -1 };
const row = (change: Partial<Field>, profile = person) => decide({ ...base, ...change }, profile);
const choices = (...texts: string[]) => texts.map(text => ({ id: 'id-' + text, text }));

it.each([
  ['Notice period', '30 days'], ['Your notice period?', '30 days'], ['Notice period (in weeks)', '30 days'],
  ['Expected salary', '600000'], ['Roll no.', 'SAMPLE17'], ['Shoe size', '9'],
])('offers a saved custom detail for %s, unchecked', (label, value) => {
  expect(row({ label })).toMatchObject({ state: 'review', value, factKey: 'custom' });
});

it('names the unit a saved detail must fit', () => {
  expect(row({ label: 'Notice period (in weeks)' }).reason).toContain('(in weeks)');
  expect(row({ label: 'Notice period (required)' }).reason).not.toContain('required');
});

it.each([
  { label: 'Current salary' }, { label: 'Notice' }, { label: 'Employee roll number' },
  { label: 'Notice period', autocomplete: 'one-time-code' }, { label: 'Notice period', section: 'Payment details' },
  { label: 'Notice period', kind: 'number' }, { label: 'Notice period', maxLength: 3 }, { label: 'Shoe size', kind: 'url' },
] as const)('does not stretch a custom detail to %j', change => {
  expect(row(change).value).toBeUndefined();
});

it('does not guess between two custom details that ask the same thing', () => {
  const twice = { ...person, custom: [fact('Notice period', '30 days'), fact('Your notice period', '60 days')] };
  expect(row({ label: 'Notice period' }, twice).value).toBeUndefined();
});

it('flags a custom detail under a heading about someone else', () => {
  expect(row({ label: 'Notice period', about: 'Passenger 2' })).toMatchObject({ state: 'review', value: '30 days' });
  expect(row({ label: 'Notice period', about: 'Passenger 2' }).reason).toContain('Passenger 2');
});

it('answers buttons only from a saved detail with the same words', () => {
  const yes = { label: 'Are you willing to relocate?', kind: 'radio', choices: choices('Yes', 'No') } as const;
  expect(row({ ...yes, choices: [...yes.choices] })).toMatchObject({ state: 'review', value: 'Yes', optionId: 'id-Yes' });
  expect(row({ ...yes, choices: choices('Definitely', 'No') }).value).toBeUndefined();
  expect(row({ label: 'Do you have a laptop?', kind: 'radio', choices: choices('Yes', 'No') }).value).toBeUndefined();
  expect(row({ label: 'I agree to the terms', kind: 'radio', choices: choices('Yes', 'No') }).state).toBe('skip');
});

it.each([
  ['10th percentage', '85.00'], ['Class X %', '85.00'], ['SSC marks (%)', '85.00'], ['12th percentage', '81.20'],
  ['HSC percentage', '81.20'], ['CGPA', '8.30'], ['Current CGPA', '8.30'], ['CGPA (out of 10)', '8.30'], ['Branch', 'Electronics'],
  ['Specialization', 'Electronics'], ['College name', 'Westbrook University'], ['Year of passing', '2026'],
  ['Department', 'Electronics'], ['Degree', 'B.Tech'], ['Highest qualification', 'B.Tech'],
  ['Total years of experience', '2'], ['Experience (in months)', '24'],
])('understands %s without an education heading, unchecked', (label, value) => {
  expect(row({ label })).toMatchObject({ state: 'review', value });
});

it('starts exact education answers checked only under an education heading', () => {
  expect(row({ label: '10th percentage', section: 'Education details' })).toMatchObject({ state: 'ready', value: '85.00' });
  expect(row({ label: 'College name', section: 'Education' })).toMatchObject({ state: 'ready' });
  expect(row({ label: 'Branch', section: 'Bank details' }).state).toBe('skip');
  expect(row({ label: 'Branch', section: 'Office details' }).value).toBeUndefined();
});

it.each(['CGPA (out of 4)', 'CGPA percentage', '10th / Diploma percentage', '10th board', '10th CGPA', 'Aggregate',
  'Years of experience with Java', 'Previous college name', 'WhatsApp number'])('leaves %s blank', label => {
  expect(row({ label }).value).toBeUndefined();
});

it('offers both ways to state experience that is not whole years', () => {
  const some = { ...person, details: { ...person.details, experienceMonths: '30' } };
  const result = row({ label: 'Years of experience', kind: 'number' }, some);
  expect(result.value).toBeUndefined();
  expect(result.alternatives).toEqual([{ label: 'Completed years', value: '2' }, { label: 'Decimal years', value: '2.5' }]);
});

it('writes only digits into number boxes', () => {
  expect(row({ label: '10th percentage', kind: 'number' })).toMatchObject({ value: '85.00' });
  expect(row({ label: 'Graduation year', kind: 'number' })).toMatchObject({ value: '2026' });
  expect(row({ label: 'Phone', kind: 'number' }).value).toBeUndefined();
  expect(row({ label: 'Phone', kind: 'number' }, { ...person, phone: '2025550111' }).value).toBe('2025550111');
});

it('takes name parts from a full name for review only', () => {
  expect(row({ label: 'First name' })).toMatchObject({ state: 'review', value: 'Rohan' });
  expect(row({ label: 'Last name' })).toMatchObject({ state: 'review', value: 'Mehta' });
  expect(row({ label: 'Middle name' })).toMatchObject({ state: 'missing', slot: 'middleName' });
  const saved = { ...person, details: { givenName: 'Rohan Test', familyName: 'Mehta' } };
  expect(row({ label: 'First name' }, saved)).toMatchObject({ state: 'ready', value: 'Rohan Test' });
  expect(row({ label: 'Full name' }, { ...saved, fullName: '' })).toMatchObject({ state: 'review', value: 'Rohan Test Mehta' });
  expect(row({ label: 'Last name' }, { ...person, fullName: 'Rohan' }).value).toBeUndefined();
  expect(row({ label: 'First name' }, { ...person, fullName: 'Dr. Rohan Mehta' }).value).toBe('Rohan');
});

it('puts a whole address in one box only when a street is saved', () => {
  expect(row({ label: 'Address', kind: 'textarea' })).toMatchObject({ state: 'review',
    value: '7B Sunrise Road, Pune, Maharashtra, 411045, India' });
  expect(row({ label: 'Permanent address', kind: 'textarea' }).value).toBeUndefined();
  expect(row({ label: 'Address', kind: 'textarea' }, { ...person, details: {} }).state).toBe('missing');
});

it('says where a typed answer can be saved', () => {
  const empty = { id: 'e', title: 'Empty', results: [] };
  for (const [label, slot] of [['First name', 'givenName'], ['Full name', 'fullName'], ['Phone', 'phone'], ['Email', 'personalEmail'],
    ['City', 'section:Address'], ['LinkedIn', 'linkedin'], ['College name', 'section:Education']] as const) {
    expect(row({ label }, empty), label).toMatchObject({ state: 'missing', slot });
  }
});

it('picks a degree option only when one fits', () => {
  const pick = (saved: string, ...texts: string[]) => degreeOption(choices(...texts), saved)?.text;
  expect(pick('B.Tech', 'B.E.', 'B.Tech', 'M.Tech')).toBe('B.Tech');
  expect(pick('BTech', 'Bachelor of Technology (B.Tech)', 'Master of Technology')).toBe('Bachelor of Technology (B.Tech)');
  expect(pick('B.Tech', 'High school', "Bachelor's degree", "Master's degree")).toBe("Bachelor's degree");
  expect(pick('B.Tech', 'B.Sc', 'B.Com')).toBeUndefined();
  expect(pick('Diploma', "Bachelor's degree")).toBeUndefined();
});

it('reads school levels and grade point scales strictly', () => {
  expect([schoolLevel('10th percentage'), schoolLevel('class 12 marks in %'), schoolLevel('100 percentage'), schoolLevel('10th marks')])
    .toEqual([10, 12, undefined, undefined]);
  expect([gradePointScale('cgpa'), gradePointScale('gpa / 4'), gradePointScale('cgpa (out of 10)'), gradePointScale('semester cgpa')])
    .toEqual([0, 4, 10, undefined]);
});

it('keeps manual answers away from protected, picked and other people’s questions', () => {
  for (const label of ['Notice period', 'Hobbies', 'Why do you want to join?']) expect(manualAllowed({ ...base, label })).toBe(true);
  for (const change of [{ label: 'Bank branch' }, { label: 'Tax ID' }, { label: 'Name', about: 'Passenger 2' }, { label: 'Date', kind: 'date' },
    { label: 'Yes', kind: 'radio' }, { label: 'Code', autocomplete: 'one-time-code' }] as const) {
    expect(manualAllowed({ ...base, ...change }), JSON.stringify(change)).toBe(false);
  }
  expect(manualAllowed({ ...base, label: 'Taxi service' })).toBe(true);
});

it('compares questions by their deciding words', () => {
  expect(questionKey('LinkedIn Profile URL')).toBe(questionKey('Linked In'));
  expect(questionKey('Current CTC')).toBe(questionKey('Your present salary'));
  expect(questionKey('Expected CTC')).not.toBe(questionKey('Current CTC'));
  expect(questionKey('Project link')).not.toBe(questionKey('Project'));
  expect(questionKey('Not willing to relocate')).not.toBe(questionKey('Willing to relocate'));
});

it('reads an example link as an example, not another question', () => {
  expect(row({ label: 'LinkedIn', kind: 'url', hint: 'https://linkedin.com/in/you' })).toMatchObject({ state: 'review', value: 'https://links.example/rohan' });
  expect(row({ label: 'Full name', hint: 'https://a.example' }).value).toBeUndefined();
});

it('completes a link typed without its scheme', () => {
  expect(tidyLink(' github.com/rohan ')).toBe('https://github.com/rohan');
  expect(tidyLink('https://a.example/x')).toBe('https://a.example/x');
  expect(tidyLink('rohan')).toBe('rohan');
  expect(validDetail('github', 'rohan')).toBe(false);
  expect(validDetail('github', 'https://github.com/rohan')).toBe(true);
});
