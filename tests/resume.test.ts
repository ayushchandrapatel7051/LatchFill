import { expect, it } from 'vitest';
import { compare, readResume, withFound, type Line } from '../packages/profiles/resume';
import { validate } from '../packages/vault/schema';
import type { Profile } from '../packages/contracts';

/** Two spaces of indentation move a line to the right, as a bullet's text would be. */
const lines = (text: string): Line[] => text.trim().split('\n').map((line, i) => ({
  text: line.trim(), x: line.startsWith('  ') ? 60 : 40, size: i === 0 ? 20 : 11 }));
const values = (text: string, urls: string[] = []) => readResume(lines(text), urls).map(item => [item.label, item.value]);

it('reads one job with the employer before or after the title', () => {
  for (const job of ['Acme Works | Data Engineer | Jan 2020 - Present', 'Data Engineer at Acme Works (01/2020 – now)', 'Data Engineer, Acme Works\t2020 - Present',
    'Acme Works\t2020 – Present\nData Engineer']) {
    const found = values('Ada Reed\nExperience\n' + job + '\n  • Built things in 2019 - 2020.');
    expect(found, job).toContainEqual(['Employer', 'Acme Works']);
    expect(found, job).toContainEqual(['Job title', 'Data Engineer']);
  }
});

it('never calls a finished job the current one', () => {
  const found = values('Ada Reed\nWork experience\nData Engineer, Acme Works\t2018 - 2020');
  expect(found).toContainEqual(['Earlier job', 'Data Engineer · Acme Works']);
  expect(found.some(([label]) => label === 'Employer')).toBe(false);
});

it.each([
  ['B.Tech in Computer Science, 2024', 'B.Tech', 'Computer Science'],
  ['Bachelor of Technology (Civil)', 'Bachelor of Technology', 'Civil'],
  ['B.E. (Electronics) Hillview Institute of Technology 2025', 'B.E.', 'Electronics'],
  ['Master of Arts, History', 'Master of Arts', 'History'],
  ['MBA', 'MBA', undefined],
])('splits the degree %s', (text, degree, branch) => {
  const found = Object.fromEntries(values('Ada Reed\nEducation\nHillview Institute of Technology\n' + text));
  expect(found).toMatchObject({ Institution: 'Hillview Institute of Technology', Degree: degree });
  expect(found['Degree branch']).toBe(branch);
});

it('keeps school results apart from the degree', () => {
  const found = Object.fromEntries(values(`Ada Reed
    Academic qualifications
    B.Sc in Physics\tNorth College\t2023\t8.1 CGPA
    Senior Secondary (Class XII)\tEast School\t2020\t88.5%
    Secondary (Class X)\tEast School\t2018\t91%`));
  expect(found).toMatchObject({ Degree: 'B.Sc', Institution: 'North College', 'Graduation year': '2023', 'Class 12 percentage': '88.5', 'Class 10 percentage': '91' });
  expect(found['Other degree']).toBeUndefined();
});

it('ignores references, relatives and numbers that are not phones', () => {
  const found = values(`Ada Reed
    ada@home.example
    Projects
    Bus Tracker 2019 - 2023
    References
    Sam Cole, sam@work.example, +1 202-555-0199
    Personal details
    Father's Name: Lee Reed`);
  expect(found).toContainEqual(['Personal email', 'ada@home.example']);
  expect(JSON.stringify(found)).not.toMatch(/sam|Cole|0199|Lee/);
  expect(found.some(([label]) => label === 'Phone')).toBe(false);
});

it('takes profile links only, not a repository or another site', () => {
  const found = Object.fromEntries(values('Ada Reed\nEducation\nMBA', ['https://github.com/ada-sample/project', 'https://www.linkedin.com/company/acme', 'javascript:alert(1)']));
  expect(found['GitHub URL']).toBeUndefined();
  expect(found['LinkedIn URL']).toBeUndefined();
});

it.each(['Ada Reed', 'ADA REED', 'Ana de la Cruz', "Siobhan O'Neil-Reed", 'J. R. Okafor', 'Zoë Åberg'])('reads the name %s', name => {
  const found = Object.fromEntries(values(name + '\nSkills\nPython'));
  expect(found['Full name']).toBe(name === 'ADA REED' ? 'Ada Reed' : name);
});

it('leaves an unclear page alone', () => {
  expect(values('Invoice 2041\nTotal due 40.00\nThank you for your order')).toEqual([]);
  expect(readResume([])).toEqual([]);
});

it('adds only what was chosen, shows what it replaces and stays valid', () => {
  const profile: Profile = { id: crypto.randomUUID(), title: 'Mine', results: [], fullName: 'Old Name', phone: '+1 202-555-0100',
    answers: [{ id: crypto.randomUUID(), question: 'Tell us about yourself', text: 'Before.' }] };
  const found = readResume(lines(`Ada Reed
    ada@home.example | +1 202-555-0142
    Summary
    I repair tide clocks and teach others how to look after them safely.
    Experience
    Data Engineer, Acme Works\t2018 - 2020
    Skills
    Python, Go`));
  const name = found.find(item => item.label === 'Full name')!;
  expect(compare(profile, name)).toEqual({ known: false, replaces: 'Old Name' });
  const one = withFound(profile, [name]);
  expect(one).toEqual({ ...profile, fullName: 'Ada Reed' });
  const all = withFound(profile, found);
  expect(all.answers).toHaveLength(1);
  expect(all.answers![0]!.text).toContain('tide clocks');
  expect(all.jobs).toHaveLength(1);
  expect(() => validate({ schemaVersion: 1, profiles: [all] })).not.toThrow();
  // Reading the same resume twice adds nothing.
  expect(found.every(item => compare(all, item).known)).toBe(true);
  expect(withFound(all, found)).toEqual(all);
});

it('stays quick and bounded on hostile text', () => {
  const start = performance.now();
  const found = readResume([{ text: 'a.'.repeat(20_000), x: 1, size: 9 }, { text: 'Projects', x: 1, size: 12 },
    ...Array.from({ length: 2000 }, (_, i) => ({ text: 'Project ' + i + ' ' + '- '.repeat(30), x: 1, size: 9 })),
    { text: 'Skills', x: 1, size: 12 }, { text: 'x, '.repeat(9000), x: 1, size: 9 }, { text: '1 '.repeat(20_000), x: 1, size: 9 }]);
  expect(performance.now() - start).toBeLessThan(1500);
  expect(found.length).toBeLessThan(40);
});
