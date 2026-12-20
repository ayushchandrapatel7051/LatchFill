import { it, expect } from 'vitest';
import { validScan } from '../packages/contracts/scan';

const field = { handle: crypto.randomUUID(), kind: 'email', label: 'Email',
  section: '', hint: '', autocomplete: '', maxLength: -1 };
const scan = { fields: [field], protectedCount: 1, skipped: 0, truncated: false };

it('rejects existing values, oversized labels and repeated handles', () => {
  expect(validScan(scan)).toBe(true);
  for (const fields of [[{ ...field, value: 'occupied' }], [field, field],
    [{ ...field, label: 'x'.repeat(161) }], [{ ...field, kind: 'password' }]]) {
    expect(validScan({ ...scan, fields })).toBe(false);
  }
});

it('accepts the mixed payment flag only for explicit native labels without a mapping', () => {
  expect(validScan({ ...scan, fields: [{ ...field, mixedPayment: true }] })).toBe(true);
  for (const extra of [{ mixedPayment: false }, { mixedPayment: 'true' },
    { mixedPayment: true, adjacent: true }, { mixedPayment: true, labelSource: 'aria-label' },
    { mixedPayment: true, fingerprint: 'a'.repeat(64) }]) {
    expect(validScan({ ...scan, fields: [{ ...field, ...extra }] })).toBe(false);
  }
});
