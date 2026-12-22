import { expect, it } from 'vitest';
import { decide } from '../packages/matcher';
import { protectedText, safeLabel } from '../packages/profiles/setup';
import { withSlot, openOn, slotLabel } from '../packages/profiles/slots';
import { validate } from '../packages/vault/schema';
import type { Profile } from '../packages/contracts';
import type { Field } from '../packages/contracts/fields';

const id = () => crypto.randomUUID();
const person: Profile = {
  id: id(), title: 'Entries', results: [], details: { degree: 'M.Tech', gradYear: '2024', workTitle: 'Engineer' },
  modules: { Education: 'Main University', Employment: 'Current Works', Projects: 'Tide Mapper' },
  degrees: [{ id: id(), institution: 'First College', degree: 'B.Tech', branch: 'Electronics', gradYear: '2022' }],
  jobs: [{ id: id(), employer: 'Earlier Labs', title: 'Intern' }],
  projects: [{ id: id(), title: 'Bus Tracker', link: 'https://code.example/bus', summary: 'Shows buses\non a map.' }],
  answers: [{ id: id(), question: 'Tell us about yourself', text: 'I build maps.\nI like tides.' },
    { id: id(), question: 'Why do you want to work here?', text: 'Your work on tides.' }],
};
const base: Field = { handle: 'f', kind: 'text', label: '', section: '', hint: '', autocomplete: '', maxLength: -1 };
const row = (change: Partial<Field>, profile = person) => decide({ ...base, ...change }, profile);

it('offers every saved degree unchecked instead of assuming the main one', () => {
  const result = row({ label: 'College name', section: 'Education details' });
  expect(result).toMatchObject({ state: 'review', value: 'Main University' });
  expect(result.alternatives).toEqual([{ label: 'Main', value: 'Main University' }, { label: 'Other 1', value: 'First College' }]);
  const { degrees: _, ...one } = person;
  expect(row({ label: 'College name', section: 'Education details' }, one)).toMatchObject({ state: 'ready' });
  expect(row({ label: 'Branch' }).alternatives).toEqual([{ label: 'Other 1', value: 'Electronics' }]);
});

it('keeps current and earlier jobs apart', () => {
  expect(row({ label: 'Current employer', section: 'Work details' })).toMatchObject({ state: 'ready', value: 'Current Works' });
  expect(row({ label: 'Employer', section: 'Work details' })).toMatchObject({ state: 'review', value: 'Current Works' });
  expect(row({ label: 'Previous company' }).alternatives).toEqual([{ label: 'Other 1', value: 'Earlier Labs' }]);
  expect(row({ label: 'Previous company' }).value).toBeUndefined();
  expect(row({ label: 'Previous designation' }).alternatives?.[0]?.value).toBe('Intern');
});

it('names the project behind each link and description', () => {
  expect(row({ label: 'Project link', kind: 'url' }).alternatives).toEqual([{ label: 'Bus Tracker', value: 'https://code.example/bus' }]);
  expect(row({ label: 'Project description', kind: 'textarea' }).alternatives?.[0]?.value).toContain('on a map');
  // One line cannot hold a description with a line break.
  expect(row({ label: 'Project description' }).alternatives ?? []).toEqual([]);
});

it('offers a long answer to the same question or topic, never checked', () => {
  for (const label of ['Tell us about yourself', 'About you', 'Briefly introduce yourself']) {
    expect(row({ label, kind: 'textarea' }), label).toMatchObject({ state: 'review', value: 'I build maps.\nI like tides.' });
  }
  expect(row({ label: 'Why are you interested in this role?', kind: 'textarea' }).value).toBe('Your work on tides.');
  const other = row({ label: 'Describe a hard decision', kind: 'textarea' });
  expect(other.value).toBeUndefined();
  expect(other.alternatives).toHaveLength(2);
});

it.each([
  { label: 'Tell us about your family', kind: 'text' }, { label: 'What are your strengths and weaknesses?', kind: 'text' },
  { label: 'Tell us about yourself', kind: 'textarea', maxLength: 10 }, { label: 'I agree to the terms about you', kind: 'textarea' },
] as const)('does not force a long answer into %j', change => {
  expect(row(change).value).toBeUndefined();
});

it('validates every new list and keeps old vaults valid', () => {
  const check = (patch: object) => () => validate({ schemaVersion: 1, profiles: [{ ...person, ...patch }] });
  expect(check({})).not.toThrow();
  expect(() => validate({ schemaVersion: 1, profiles: [{ id: id(), title: 'Old', results: [] }] })).not.toThrow();
  const [answer] = person.answers!; const [degree] = person.degrees!; const [project] = person.projects!;
  for (const patch of [
    { answers: [{ ...answer, text: 'x'.repeat(5001) }] }, { answers: [{ ...answer, question: 'Your password' }] }, { answers: [answer, answer] },
    { answers: [{ ...answer, text: ' ' }] }, { answers: [{ ...answer, text: 'a\u0000b' }] }, { degrees: [{ ...degree, gradYear: '22' }] },
    { degrees: [{ ...degree, extra: 'x' }] }, { projects: [{ ...project, link: 'javascript:alert(1)' }] }, { projects: [{ ...project, title: 'a\nb' }] },
    { jobs: [{ id: id(), employer: '', title: '' }] }, { jobs: Array.from({ length: 11 }, () => ({ id: id(), employer: 'x', title: '' })) },
    { sites: ['http://plain.example'] }, { sites: ['https://a.example', 'https://a.example'] }, { sites: ['https://a.example/path'] },
  ]) expect(check(patch), JSON.stringify(patch).slice(0, 90)).toThrow();
});

it('lets only one profile claim a site', () => {
  const second: Profile = { id: id(), title: 'Second', results: [] };
  const first = openOn([person, second], 'https://a.example', person.id);
  expect(first[0]!.sites).toEqual(['https://a.example']);
  const moved = openOn(first, 'https://a.example', second.id);
  expect(moved.map(p => p.sites)).toEqual([undefined, ['https://a.example']]);
  expect(openOn(moved, 'https://a.example').every(p => !('sites' in p))).toBe(true);
  expect(openOn(moved, 'https://a.example', second.id)).toEqual(moved);
  expect(() => validate({ schemaVersion: 1, profiles: [{ ...person, sites: ['https://a.example'] }, { ...second, sites: ['https://a.example'] }] })).toThrow();
});

it('saves a typed answer only where it is valid', () => {
  expect(withSlot(person, 'givenName', ' Rowan ')?.details?.givenName).toBe('Rowan');
  expect(withSlot(person, 'github', 'github.com/rowan')?.details?.github).toBe('https://github.com/rowan');
  expect(withSlot(person, 'section:Address', 'Pune')?.modules?.Address).toBe('Pune');
  for (const [slot, value] of [['personalEmail', 'nobody'], ['gradYear', '26'], ['phone', '1'.repeat(33)], ['fullName', '  '], ['fullName', 'a\nb']] as const) {
    expect(withSlot(person, slot, value), slot).toBeUndefined();
  }
  expect(slotLabel('section:Employment')).toBe('Employer');
});

it('reads short sensitive words as words', () => {
  for (const label of ['Company size', 'Shipping notes', 'Author name', 'Cardiology ward', 'Japan visits']) expect(safeLabel(label), label).toBe(true);
  for (const label of ['PAN', 'P.A.N', 'PIN code', 'Bank name', 'Tax', 'pancard', 'Credit-card', 'Auth key', 'S S N', 'Aadhaar']) expect(safeLabel(label), label).toBe(false);
  expect(protectedText('Why do you want to join our company?')).toBe(false);
});
