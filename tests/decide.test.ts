import { expect, it } from 'vitest';
import { practice } from '../fixtures/profile';
import { decide } from '../packages/matcher';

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
