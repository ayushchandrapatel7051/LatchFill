import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decide } from '../packages/matcher/index';
import { practice } from '../fixtures/profile';

const raw = readFileSync('fixtures/families.json');
const partitions = JSON.parse(raw);
const profile = {
  ...practice, phone: '0010000000',
  modules: { ...practice.modules, Employment: 'Example Co', Education: 'Example School',
    Teaching: 'Physics', Research: 'Example Lab', Social: 'https://portfolio.example', Projects: 'Field study' },
  details: { ...practice.details, workEmail: 'staff@lab.example', branch: 'Physics',
    mailingCity: 'Example City', workTitle: 'Editor', experienceMonths: '24' },
};
const answers = {
  name: 'Practice Applicant', personal: 'mira@home.example', college: 'mira@campus.example',
  work: 'staff@lab.example', phone: '0010000000', current: 'Bengaluru', permanent: 'Patna',
  mailing: 'Example City', school: '88.00', department: 'Physics', term4: '8.68',
  job: 'Editor', employer: 'Example Co', months: '24', research: 'Example Lab',
  portfolio: 'https://portfolio.example', branch: 'Physics', institution: 'Example School', year: '2028',
};

it('keeps evaluation families disjoint and frozen', () => {
  expect(createHash('sha256').update(raw).digest('hex')).toBe(
    readFileSync('fixtures/families.sha256', 'utf8').split(' ')[0]);
  const ids = Object.values(partitions).flatMap(Object.keys);
  expect(new Set(ids).size).toBe(30);
  expect(Object.keys(partitions.holdout)).toHaveLength(10);
});

for (const [split, families] of Object.entries(partitions)) {
  it('measures ' + split + ' families', () => {
    let wrongReady = 0;
    for (const [family, fields] of Object.entries(families)) {
      let ready = 0, eligible = 0, mistakes = 0, unsafe = 0;
      const start = performance.now();
      for (const [section, label, key] of fields) {
        const actual = decide({ handle: 'fixture', kind: 'text', section, label,
          maxLength: -1, hint: '', autocomplete: '' }, profile);
        const answerable = Object.hasOwn(answers, key);
        const expected = answerable ? 'ready' : key;
        if (answerable) eligible++;
        if (actual.state === 'ready') ready++;
        if (actual.state !== expected || (answerable && actual.value !== answers[key])) {
          mistakes++;
          if (actual.state === 'ready') unsafe++;
        }
      }
      const ms = (performance.now() - start).toFixed(3);
      if (process.env.REPORT_FAMILIES) {
        console.log([split, family, fields.length, eligible, ready, mistakes, unsafe, ms].join(','));
      }
      wrongReady += unsafe;
    }
    expect(wrongReady).toBe(0);
  });
}
