import { expect, it } from 'vitest';
import { roleList, safeLabel, sections } from '../packages/profiles/setup';

it('combines all role presets without duplicating sections', () => {
  expect(roleList).toHaveLength(9);
  const all = sections(roleList, []);
  expect(all).toHaveLength(10);
  expect(new Set(all).size).toBe(all.length);
  expect(sections(['Student', 'Job seeker', 'General user'], [])).toEqual(
    ['Address', 'Social', 'Education', 'Projects', 'Skills', 'Employment', 'Preferences']);
  expect(sections([], ['Research'])).toEqual(['Address', 'Social', 'Research']);
});

it.each(['P.A.S.S.W.O.R.D', 'One-time code', 'ＯＴＰ', 'Card number', 'Tax ID', 'Consent'])(
  'rejects protected custom label %s', label => expect(safeLabel(label)).toBe(false),
);

it('allows an ordinary custom label', () => {
  expect(safeLabel('Preferred editor')).toBe(true);
});
