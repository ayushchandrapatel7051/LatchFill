import { expect, it } from 'vitest';
import { addSamples, sampleProfiles } from '../fixtures/samples';
import { decide } from '../packages/matcher';
import { roleList } from '../packages/profiles/setup';
import { validate } from '../packages/vault/schema';
import type { Profile } from '../packages/contracts';

const field = { handle: 'field', kind: 'text', autocomplete: '', section: 'Student details',
  hint: '', maxLength: -1 } as const;
const blank = (title: string): Profile => ({ id: crypto.randomUUID(), title, results: [] });

it('offers one valid sample profile per role preset', () => {
  const profiles = sampleProfiles();
  expect(profiles.map(p => p.title.split(' · ')[0])).toEqual(roleList);
  expect(() => validate({ schemaVersion: 1, profiles })).not.toThrow();
  for (const profile of profiles) {
    expect(profile.fullName && profile.phone && profile.personalEmail && profile.details?.birthDate).toBeTruthy();
    expect(profile.custom?.length).toBeGreaterThan(0);
  }
});

it('keeps every sample address on the reserved domain the package check rejects', () => {
  const text = JSON.stringify(sampleProfiles());
  const addresses = text.match(/[\w.+-]+@[\w.-]+|https:\/\/[^"\s]+/g) ?? [];
  expect(addresses.length).toBeGreaterThan(30);
  for (const address of addresses) expect(address).toMatch(/\.sample\.example(\/|$)/);
});

it('generates fresh opaque IDs on every call', () => {
  const [a] = sampleProfiles();
  const [b] = sampleProfiles();
  expect(a?.id).not.toBe(b?.id);
  expect(a?.custom?.[0]?.id).not.toBe(b?.custom?.[0]?.id);
});

it('never replaces a saved profile whose nickname matches a sample', () => {
  const mine = blank('  STUDENT · Aanya Iyer ');
  const next = addSamples([mine]);
  expect(next[0]).toBe(mine);
  expect(next).toHaveLength(9);
  expect(next.filter(p => p.title.toLowerCase().includes('aanya'))).toEqual([mine]);
  expect(() => validate({ schemaVersion: 1, profiles: next })).not.toThrow();
  expect(addSamples(next)).toHaveLength(9);
});

it('stops at the 20 profile vault limit', () => {
  const fifteen = Array.from({ length: 15 }, (_, i) => blank('Mine ' + i));
  const next = addSamples(fifteen);
  expect(next).toHaveLength(20);
  expect(() => validate({ schemaVersion: 1, profiles: next })).not.toThrow();
  expect(addSamples(next)).toHaveLength(20);
});

it('exercises ready and refused matches without converting scales', () => {
  const byRole = (role: string) => sampleProfiles().find(p => p.title.startsWith(role))!;
  const student = byRole('Student');
  expect(decide({ ...field, label: 'CGPA through semester 5' }, student)).toMatchObject({ state: 'ready', value: '8.72' });
  expect(decide({ ...field, label: 'College email' }, student)).toMatchObject({ state: 'ready', value: student.collegeEmail });
  // The researcher's grades are out of 4, so a question out of 10 stays blank.
  const researcher = decide({ ...field, label: 'CGPA through semester 2' }, byRole('Researcher'));
  expect(researcher.state).toBe('review');
  expect(researcher.value).toBeUndefined();
  expect(decide({ ...field, label: 'Aggregate' }, student).value).toBeUndefined();
});
