import { expect, it } from 'vitest';
import { manualAllowed, remembered } from '../packages/matcher/manual';
import { validate } from '../packages/vault/schema';

const origin = 'https://club.example';
const fact = { id: crypto.randomUUID(), label: 'Club code', value: 'CLUB042' };
const field = { handle: 'one', kind: 'text', fingerprint: 'a'.repeat(64), section: 'Club membership',
  label: 'Member reference', hint: '', autocomplete: '', maxLength: -1 } as const;
const binding = { origin, fingerprint: field.fingerprint, created: '2026-01-01', adapter: 1, customId: fact.id } as const;
const profile = { id: crypto.randomUUID(), title: 'Test', results: [], custom: [fact], bindings: [binding] };

it('limits manual bindings to the original profile and matching structure', () => {
  expect(remembered(profile, field, origin)).toEqual(fact);
  expect(remembered(profile, field, origin + '.example')).toBeUndefined();
  expect(remembered(profile, { ...field, fingerprint: 'b'.repeat(64) }, origin)).toBeUndefined();
  expect(remembered({ ...profile, bindings: [] }, field, origin)).toBeUndefined();
  expect(manualAllowed({ ...field, autocomplete: 'one-time-code' })).toBe(false);
  expect(manualAllowed({ ...field, section: 'Payment' })).toBe(false);
  expect(manualAllowed({ ...field, label: 'Consent' })).toBe(false);
});

it('rejects duplicate and dangling bindings', () => {
  validate({ schemaVersion: 1, profiles: [profile] });
  for (const change of [{ custom: [] }, { bindings: [binding, binding] }]) {
    expect(() => validate({ schemaVersion: 1, profiles: [{ ...profile, ...change }] })).toThrow();
  }
});
