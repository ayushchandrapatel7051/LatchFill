import { expect, it } from 'vitest';
import { secureOrigin, validTarget } from '../packages/contracts/target';

const target = { tabId: 1, documentId: 'doc-1', origin: 'https://form.example', createdAt: 1, expiresAt: 120001 };

it('keeps only the destination origin and expires at the deadline', () => {
  expect(secureOrigin(target.origin + '/form?q=1')).toBe(target.origin);
  expect(validTarget(target, 1)).toBe(true);
  expect(validTarget(target, 120001)).toBe(false);
  expect(validTarget(target, 0)).toBe(false);
});

it.each(['http://form.example', 'chrome://settings', 'file:///form', 'https://a@form.example', 'invalid'])(
  'refuses unsupported destinations %s', input => expect(secureOrigin(input)).toBeUndefined(),
);

it.each([{ tabId: -1 }, { origin: target.origin + '/path' }, { documentId: '' },
  { unrelated: true }, { expiresAt: 120002 }])('rejects malformed offers %j', change => {
  expect(validTarget({ ...target, ...change }, 2)).toBe(false);
});
