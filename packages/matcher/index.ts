import type { Decision, Profile } from '../contracts';
import type { Field } from '../contracts/fields';

export function initiallySelected(decision: Decision): boolean {
  return decision.state === 'ready';
}


export type Suggestion = Decision & { value?: string };

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/e-mail/g, 'email')
    .replace(/[\s:*,?]+/g, ' ').trim();
}

export function decide(field: Field, profile: Profile): Suggestion {
  const { handle, kind, maxLength } = field;
  const [label, section, hint, token] = [normalize(field.label), normalize(field.section),
    normalize(field.hint), normalize(field.autocomplete)] as const;
  const evidence = [label, section].filter(Boolean);
  const abstain = (state: Decision['state'], reason: string): Suggestion =>
    ({ handle, state, reason, evidence });
  const suggest = (factKey: string, value: string | undefined, reason: string): Suggestion => {
    if (!value) return abstain('missing', 'No matching answer in this profile.');
    if (value.length > 1024 || (maxLength >= 0 && value.length > maxLength)) {
      return abstain('review', 'Answer exceeds the field length.');
    }
    return { handle, state: 'ready', reason, evidence, factKey, value };
  };
  if (/password|otp|one.time|payment|card|consent|medical|government|legal|verification|security|bank|tax|captcha/.test(
    [label, section, hint, token].join(' '))) return abstain('skip', 'Protected field.');
  if (!label) return abstain('skip', 'No label.');
  const student = /^(student|education|academic|college)( details| information)?$/.test(section);
  const conflict = () => abstain('review', 'Check the field context and format.');
  if ((section && !student && !/^(contact|personal|applicant)( details| information)?$/.test(section)) ||
      (hint && hint !== label)) return conflict();
  if (token && token !== 'on' && token !== 'off' && !((token === 'email' && label.includes('email')) ||
      (token === 'name' && label === 'full name') || (token === 'tel' && /^(phone|mobile)/.test(label)))) {
    return conflict();
  }
  if (/^(full name|applicant name)$/.test(label) && kind === 'text') {
    return suggest('person.fullName', profile.fullName, 'Full name from this profile.');
  }
  if (/^(phone|phone number|mobile number)$/.test(label) && (kind === 'text' || kind === 'tel')) {
    return suggest('contact.phone', profile.phone, 'Phone from this profile.');
  }
  if (/^(college|institutional|university|personal) email( address)?$/.test(label)) {
    if (kind !== 'email' && kind !== 'text') return conflict();
    if (label.startsWith('personal')) {
      return suggest('contact.personalEmail', profile.personalEmail, 'Personal email from this profile.');
    }
    if (!student && (section || label.startsWith('institutional'))) return conflict();
    return suggest('contact.collegeEmail', profile.collegeEmail, 'College email from this profile.');
  }
  const term = /^(cgpa|sgpa) (?:through |up to )?(?:semester|sem) ([1-9][0-9]?)$/.exec(label);
  if (term) {
    if (!student || kind !== 'text') return conflict();
    const semester = Number(term[2]);
    const metric = term[1]!.toUpperCase();
    const matches = profile.results.filter(r => r.semester === semester && r.metric === metric);
    if (!matches.length) return abstain('missing', 'No exact result for this semester and metric.');
    if (matches.length !== 1 || matches[0]?.scale !== 10) return conflict();
    return suggest('education.' + metric + '.' + semester, matches[0].value,
      'Academic record · Semester ' + semester + ' · ' + metric + ' out of 10.');
  }
  if (label === 'aggregate') return abstain('review', 'The grading scale and period are unclear.');
  return abstain('review', 'No unambiguous match. Leave blank.');
}
