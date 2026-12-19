import { expect, it } from 'vitest';
import { initiallySelected } from '../packages/matcher';

it.each(['ready', 'review', 'missing', 'skip'] as const)(
  'sets the initial checkbox for %s',
  (state) => {
    expect(initiallySelected({ handle: 'f1', state, reason: '', evidence: [] }))
      .toBe(state === 'ready');
  },
);
