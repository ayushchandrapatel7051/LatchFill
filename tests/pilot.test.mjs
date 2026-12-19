import { expect, it } from 'vitest';
import { summarize } from '../scripts/pilot.mjs';

it('excludes unpaired outcomes and keeps slower assisted attempts', () => {
  expect(summarize([
    { outcome: 'correct', manual: 50, assisted: 60 },
    { outcome: 'correct', manual: 100, assisted: 50 },
    { outcome: 'incorrect' }, { outcome: 'helped' }, { outcome: 'abandoned' },
  ])).toEqual({ paired: 2, abandoned: 1, incorrect: 1, assistedByFacilitator: 1, medianSavingPercent: 15 });
  expect(summarize([]).medianSavingPercent).toBeNull();
  expect(() => summarize([{ outcome: 'correct', manual: 0, assisted: 10 }])).toThrow();
});
