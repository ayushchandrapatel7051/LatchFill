import { describe, expect, it } from 'vitest';
import { decide, initiallySelected } from '../packages/matcher';
import { countryOf, sameCountry, sameState } from '../packages/matcher/country';
import { formatDate, optionNumber, optionsPart, parseFormat } from '../packages/matcher/dates';
import type { Profile } from '../packages/contracts';
import type { Field } from '../packages/contracts/fields';

// Fictional person. Day and month are both 12 or less, so a swapped order shows.
const person: Profile = {
  id: 'p03', title: 'Formats', fullName: 'Rowan Example', phone: '+1 202-555-0188',
  personalEmail: 'rowan@home.example', results: [],
  details: { givenName: 'Rowan', familyName: 'Example', birthDate: '1998-03-07', street: '1 Test Lane',
    street2: 'Unit 4', state: 'Illinois', country: 'United States', postalCode: '62704', workTitle: 'Analyst', gradYear: '2020' },
  modules: { Address: 'Testville', Employment: 'Example Works', Education: 'Lakeside College', Social: 'https://rowan.example' },
};
const base: Field = { handle: 'field', kind: 'text', label: '', section: '', hint: '', autocomplete: '', maxLength: -1 };
const row = (change: Partial<Field>, profile = person) => decide({ ...base, ...change }, profile);
const list = (texts: string[]) => texts.map((text, i) => ({ id: 'o' + i, text }));
const range = (from: number, to: number, text: (n: number) => string) =>
  Array.from({ length: to - from + 1 }, (_, i) => text(from + i));
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

describe('typed date of birth', () => {
  it.each([
    ['Date of birth', 'DD/MM/YYYY', '07/03/1998'],
    ['Date of birth', 'MM/DD/YYYY', '03/07/1998'],
    ['DOB', 'dd-mm-yyyy', '07-03-1998'],
    ['Date of birth', 'dd.mm.yyyy', '07.03.1998'],
    ['D.O.B', 'YYYY/MM/DD', '1998/03/07'],
    ['Date of birth (YYYY-MM-DD)', '', '1998-03-07'],
    ['Birth date (mm/dd/yy)', '', '03/07/98'],
    ['Birthday', 'D/M/YYYY', '7/3/1998'],
  ])('writes %s in the stated format %s', (label, hint, value) => {
    const result = row({ label, hint });
    expect(result).toMatchObject({ state: 'review', value, factKey: 'birthDate' });
    expect(initiallySelected(result)).toBe(false);
  });

  it.each([
    ['Date of birth', ''],
    ['Date of birth', 'e.g. 05/04/1990'],
    ['Date of birth (DD/MM/YYYY)', 'MM/DD/YYYY'],
    ['Date of birth', 'DD/DD/YYYY'],
    ['Date of birth', 'DD/MM/YYY'],
  ])('never guesses the order for %s with placeholder "%s"', (label, hint) => {
    expect(row({ label, hint }).value).toBeUndefined();
  });

  it('refuses other people and other dates', () => {
    for (const label of ["Mother's date of birth", 'Date of joining (DD/MM/YYYY)', 'Start date']) {
      expect(row({ label, hint: 'DD/MM/YYYY' }).value).toBeUndefined();
    }
    expect(row({ label: 'Date of birth', hint: 'DD/MM/YYYY', section: 'Spouse' }).value).toBeUndefined();
    expect(row({ label: 'Date of birth', hint: 'DD/MM/YYYY', autocomplete: 'bday-day' }).value).toBeUndefined();
  });

  it.each([
    ['Day', 'DD', '07'], ['Day', 'D', '7'], ['Month', 'MM', '03'], ['Year', 'YYYY', '1998'], ['Year', 'YY', '98'], ['Month', '', '03'],
  ])('fills the typed part %s with hint "%s"', (label, hint, value) => {
    expect(row({ label, hint, section: 'Date of birth' })).toMatchObject({ state: 'review', value });
  });

  it('needs a birth group for a bare day, month or year', () => {
    expect(row({ label: 'Year', hint: 'YYYY' }).value).toBeUndefined();
    expect(row({ label: 'Day', section: 'Preferred delivery date' }).value).toBeUndefined();
    expect(row({ label: 'Month', hint: 'YYYY', section: 'Date of birth' }).value).toBeUndefined();
  });

  it('parses only complete, unambiguous formats', () => {
    expect(formatDate('1998-03-07', parseFormat('dd/mm/yyyy')!)).toBe('07/03/1998');
    for (const text of ['dd/mm', 'dd/mm/yyyy/yy', 'mm/mm/yyyy', 'ddd/mm/yyyy', 'dd/mm-yyyy', 'yyy/mm/dd']) {
      expect(parseFormat(text)).toBeUndefined();
    }
  });
});

describe('date of birth dropdowns', () => {
  it.each([
    ['Month', months, 'March'],
    ['Month', months.map(m => m.slice(0, 3).toUpperCase()), 'MAR'],
    ['Month', range(1, 12, n => String(n).padStart(2, '0') + ' - ' + months[n - 1]), '03 - March'],
    ['Month', range(1, 12, n => months[n - 1] + ' (' + n + ')'), 'March (3)'],
    ['Day', range(1, 31, n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th')), '7th'],
    ['Day', range(1, 31, n => String(n).padStart(2, '0')), '07'],
    ['MM', range(1, 12, String), '3'],
    ['YYYY', range(1940, 2012, String), '1998'],
  ])('finds the one %s option among varied option texts', (label, texts, value) => {
    const result = row({ kind: 'select', label, section: 'Date of birth', choices: list(texts) });
    expect(result).toMatchObject({ state: 'review', value, factKey: 'birthDate' });
    expect(result.optionId).toBeDefined();
  });

  it('reads which part a select labelled "Date of birth" holds from its options', () => {
    const select = (texts: string[]) => row({ kind: 'select', label: 'Date of birth', choices: list(texts) });
    expect(select(range(1, 31, String))).toMatchObject({ value: '7' });
    expect(select(months)).toMatchObject({ value: 'March' });
    expect(select(range(1940, 2012, String).reverse())).toMatchObject({ value: '1998' });
    expect(select(['Option A', 'Option B']).value).toBeUndefined();
    expect(select(range(1, 20, String)).value).toBeUndefined();
  });

  it('refuses a label that disagrees with the options and duplicate answers', () => {
    expect(row({ kind: 'select', label: 'Month', section: 'Date of birth', choices: list(range(1940, 2012, String)) }).value).toBeUndefined();
    expect(row({ kind: 'select', label: 'Day', section: 'Date of birth', choices: list(months) }).value).toBeUndefined();
    expect(row({ kind: 'select', label: 'Month', section: 'Date of birth', choices: list(['March', '03', 'April']) }).value).toBeUndefined();
    expect(row({ kind: 'select', label: 'Expiry month', choices: list(months) }).value).toBeUndefined();
    expect(row({ kind: 'select', label: 'Month', section: "Spouse's date of birth", choices: list(months) }).value).toBeUndefined();
  });

  it('reads option numbers strictly', () => {
    expect(optionNumber('Sept', 'month')).toBe(9);
    expect(optionNumber('03 - April', 'month')).toBeUndefined();
    expect(optionNumber('32', 'day')).toBeUndefined();
    expect(optionNumber('7 apples', 'day')).toBeUndefined();
    expect(optionNumber('98', 'year')).toBeUndefined();
    expect(optionsPart(range(1, 12, String))).toBe('month');
    expect(optionsPart(range(1, 30, String))).toBe('day');
  });
});

describe('countries and states', () => {
  it('names a country in common ways', () => {
    for (const text of ['United States', 'United States of America', 'USA', 'U.S.A.', 'US', 'United States (US)', 'US - United States']) {
      expect(countryOf(text)).toBe('US');
    }
    expect(countryOf('Turkey')).toBe('TR');
    expect(countryOf('Türkiye')).toBe('TR');
    expect(countryOf("Cote d'Ivoire")).toBe('CI');
    expect(countryOf('Bosnia and Herzegovina')).toBe('BA');
    for (const text of ['United States Minor Outlying Islands', 'United', 'America', 'States', 'Canada (US)', 'EU', 'Congo']) {
      expect(countryOf(text)).not.toBe('US');
    }
    expect(countryOf('Congo')).toBeUndefined();
  });

  it('matches states only inside the saved country', () => {
    for (const text of ['Illinois', 'IL', 'Illinois (IL)', 'IL - Illinois', 'Illinois - IL']) {
      expect(sameState(text, 'Illinois', 'United States')).toBe(true);
    }
    expect(sameState('Illinois (IA)', 'Illinois', 'United States')).toBe(false);
    expect(sameState('IN', 'Illinois', 'United States')).toBe(false);
    expect(sameState('WA', 'Western Australia', 'Australia')).toBe(true);
    expect(sameState('WA', 'Washington', 'Australia')).toBe(false);
    expect(sameState('KA', 'Karnataka', 'India')).toBe(false);
    expect(sameCountry('USA', 'United States')).toBe(true);
  });

  it('picks the exact option first and refuses two other spellings', () => {
    const country = (texts: string[], saved = 'United States') =>
      row({ kind: 'select', label: 'Country', choices: list(texts) }, { ...person, details: { ...person.details, country: saved } });
    expect(country(['Canada', 'United States', 'USA'])).toMatchObject({ state: 'review', value: 'United States' });
    expect(country(['Canada', 'United States of America'])).toMatchObject({ state: 'review', value: 'United States of America' });
    expect(country(['United States', 'United States of America'], 'USA').value).toBeUndefined();
    expect(country(['Canada', 'United States Minor Outlying Islands']).value).toBeUndefined();
    expect(row({ kind: 'select', label: 'Country / Region', choices: list(['Canada', 'USA']) })).toMatchObject({ value: 'USA' });
    expect(row({ kind: 'select', label: 'State', choices: list(['IA', 'IL', 'IN']) })).toMatchObject({ value: 'IL' });
  });

  it('never answers a country question that is not the current country', () => {
    for (const label of ['Nationality', 'Country of birth', 'Country code', 'Citizenship']) {
      expect(row({ kind: 'select', label, choices: list(['India', 'United States']) }).value).toBeUndefined();
    }
    expect(row({ kind: 'select', label: 'State', section: 'Permanent address', choices: list(['Illinois']) }).value).toBeUndefined();
  });
});
