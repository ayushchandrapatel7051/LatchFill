import { describe, expect, it } from 'vitest';
import { contexts } from '../fixtures/context';
import { decide } from '../packages/matcher';
import { validDetail, validResults } from '../packages/profiles/details';

for (const fixture of contexts) {
  describe(fixture.id, () => {
    it.each(fixture.cases)('%s / %s', (section, label, state, value) => {
      const row = decide({ handle: 'field', section, label, kind: 'text',
        hint: '', autocomplete: '', maxLength: -1 }, fixture.profile);
      expect(row.state).toBe(state);
      expect(row.value).toBe(value);
    });
  });
}

it('rejects academic conflicts and out of range values', () => {
  const result = { semester: 2, scale: 4, metric: 'CGPA' as const, value: '3.85' };
  expect(validResults([result, result])).toBe(false);
  expect(validResults([{ ...result, value: '4.01' }])).toBe(false);
  expect(validDetail('school10', '100.1')).toBe(false);
  expect(validDetail('gradYear', '28')).toBe(false);
});

it('validates native date input with calendar rules', () => {
  expect(validDetail('birthDate', '2000-02-29')).toBe(true);
  expect(validDetail('birthDate', '2001-02-29')).toBe(false);
  expect(validDetail('availableDate', '03/04/2027')).toBe(false);
});
