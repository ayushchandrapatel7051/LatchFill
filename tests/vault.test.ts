import { expect, it } from 'vitest';
import { parseEnvelope } from '../packages/vault/codec';
import { validate } from '../packages/vault/schema';

const header = { format: 1, id: crypto.randomUUID(), revision: 1, kdf: 'PBKDF2-SHA256',
  iterations: 600000, algorithm: 'AES-256-GCM', salt: btoa('s'.repeat(16)),
  iv: btoa('i'.repeat(12)), ciphertext: btoa('c'.repeat(17)) };

it('requires compact, unique, bounded envelope fields before derivation', () => {
  const raw = JSON.stringify(header);
  expect(() => parseEnvelope("x".repeat(4 * 1024 * 1024 + 1))).toThrow();
  expect(parseEnvelope(raw)).toEqual(header);
  expect(() => parseEnvelope('{"format":1,' + raw.slice(1))).toThrow();
  for (const patch of [{ format: 2 }, { iterations: 1 }, { revision: -1 }, { extra: true },
    { salt: header.salt + '\n' }, { iv: btoa('short') }, { ciphertext: '?' }]) {
    expect(() => parseEnvelope(JSON.stringify({ ...header, ...patch }))).toThrow();
  }
});

it('requires a closed schema with unique profiles and valid grade ranges', () => {
  const profile = { id: crypto.randomUUID(), title: 'Practice', results: [] };
  const vault = { schemaVersion: 1, profiles: [profile] };
  validate(vault);
  expect(() => validate({ ...vault, profiles: [profile, profile] })).toThrow();
  for (const patch of [{ extra: 'x' }, { modules: { constructor: 'x' } },
    { custom: [{ id: crypto.randomUUID(), label: 'password', value: 'blocked' }] },
    { results: [{ semester: 1, metric: 'CGPA', scale: 10, value: '11' }] }]) {
    expect(() => validate({ ...vault, profiles: [{ ...profile, ...patch }] })).toThrow();
  }
});
