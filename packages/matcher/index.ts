import { countryCode } from './country';
import { validDetail } from '../profiles/details';
import type { Decision, Profile } from '../contracts';
import type { Field } from '../contracts/fields';

export function initiallySelected(decision: Decision): boolean {
  return decision.state === 'ready';
}

export type EntryFormat = 'email' | 'countryCode' | 'text';
export type Suggestion = Decision & {
  value?: string;
  optionId?: string;
  entry?: EntryFormat;
  alternatives?: { label: string; value: string }[];
};

export function validEntry(format: EntryFormat, value: string, maxLength: number) {
  if (!value.trim() || value.length > 1024 || (maxLength >= 0 && value.length > maxLength)) return false;
  if (format === 'email') return validDetail('workEmail', value);
  if (format === 'countryCode') return /^[A-Za-z]{2}$/.test(value) && !!countryCode(value);
  return true;
}

const cityLabel = /^(city|address ?level ?2)$/;
const stateLabel = /^(state|province|state ?\/ ?province|address ?level ?1)$/;
const postalLabel = /^(zip|zip code|postal ?code|postcode|zip ?\/ ?postal code)$/;
const codeLabel = /^country (code|\((?:2-(?:digit|letter) )?(?:abbreviation|abbr\.?|code)\))$/;

// Some sites display the literal HTML autocomplete name as their label.
// Interpret it only when the separate autocomplete attribute agrees.
const literalLabels = new Map([
  ['given-name', 'given name'], ['additional-name', 'additional name'], ['family-name', 'family name'],
  ['street-address', 'street address'], ['address-line1', 'address line 1'],
  ['address-line2', 'address line 2'], ['address-line3', 'address line 3'],
  ['address-level1', 'address level 1'], ['address-level2', 'address level 2'],
  ['postal-code', 'postal code'], ['country-name', 'country'],
]);

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/e-mail/g, 'email')
    .replace(/\((?:required|optional|mandatory)\)/g, ' ')
    .replace(/[\s:*,?]+/g, ' ').trim();
}

// HTML autocomplete tokens corroborate a label that asks the same question.
// Unknown or compound tokens and any disagreement stay conflicts.
const tokenLabels = new Map<string, RegExp>([
  ['name', /^(full name|applicant name|name|your name|customer name)$/],
  ['given-name', /^(first name|given name|forename)$/],
  ['additional-name', /^(middle name|additional name|middle initial)$/],
  ['family-name', /^(last name|surname|family name)$/],
  ['email', /email/],
  ['tel', /^(phone|mobile|tel|cell phone|home phone|work telephone)/],
  ['street-address', /^(street ?address|address)$/],
  ['address-line1', /^(address line 1|address 1|street address|address|street)$/],
  ['address-line2', /^(address line 2|address 2)$/],
  ['address-line3', /^(address line 3|address 3)$/],
  ['address-level1', stateLabel],
  ['address-level2', cityLabel],
  ['postal-code', postalLabel],
  ['country', /^country$/],
  ['country-name', /^country$/],
  ['organization', /^(company|company name|organization|organisation)$/],
  ['organization-title', /^(job title|position)$/],
  ['url', /^(website|web site|homepage)$/],
]);

// A placeholder such as "Enter first name" or "Your email" restates the label.
function restates(hint: string, label: string) {
  return hint === label ||
    hint.replace(/^(?:please )?(?:(?:enter|type|input|provide|add)(?: your| the| a)?|your) /, '') === label;
}

const months = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'];

function birthPart(label: string, section: string, token: string) {
  const full = /^(date of birth|dob|birth date)$/;
  if (full.test(label)) return 'date';
  const explicit = /^(?:date of birth|dob|birth) (day|month|year)$/.exec(label) ??
    /^(day|month|year) of birth$/.exec(label);
  if (explicit) return explicit[1];
  if (/^(day|month|year)$/.test(label) && (full.test(section) || token === 'bday-' + label)) return label;
}

function matchesBirthOption(text: string, part: string, date: string) {
  if (part === 'date') return text === date;
  if (part === 'year') return text === date.slice(0, 4);
  const digits = part === 'day' ? date.slice(8) : date.slice(5, 7);
  if (text === digits || text === String(Number(digits))) return true;
  const month = months[Number(digits) - 1];
  return part === 'month' && !!month && (text.toLowerCase() === month || text.toLowerCase() === month.slice(0, 3));
}

export function decide(field: Field, profile: Profile): Suggestion {
  const result = match(field, profile);
  if (field.mixedPayment && result.state === 'ready') {
    return { ...result, state: 'review',
      reason: result.reason + ' Confirm for this mixed payment form.' };
  }
  if (result.state !== 'ready') return result;
  if (field.adjacent) return { ...result, state: 'review', reason: result.reason + ' Confirm the adjacent label.' };
  if (field.labelSource === 'placeholder') {
    return { ...result, state: 'review', reason: result.reason + ' Confirm the field. Its only label is placeholder text.' };
  }
  if (field.labelSource === 'aria-label') {
    return { ...result, state: 'review', reason: result.reason + ' Confirm the field. It has no visible label.' };
  }
  return result;
}

function match(field: Field, profile: Profile): Suggestion {
  const { handle, kind, maxLength } = field;
  const [rawLabel, section, hint, token] = [normalize(field.label), normalize(field.section),
    normalize(field.hint), normalize(field.autocomplete)] as const;
  const label = rawLabel === token ? literalLabels.get(token) ?? rawLabel : rawLabel;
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
  if (/password|otp|one.time|payment|card|\bcc-|consent|agree|terms|medical|government|legal|verification|security|bank|tax|captcha/.test(
    [label, section, hint, token].join(' '))) return abstain('skip', 'Protected field.');
  if (!label) return abstain('skip', 'No label.');
  const student = /^(student|education|academic|college)( details| information)?$/.test(section);
  const conflict = () => abstain('review', 'Check the field context and format.');
  if (hint && !restates(hint, rawLabel) && !restates(hint, label)) return conflict();
  const general = !section || /^(contact|personal|applicant|volunteer)( registration| details| information)?$/.test(section);
  const birth = (kind === 'select' || kind === 'date') && birthPart(label, section, token);
  if (birth) {
    const expected = birth === 'date' ? 'bday' : 'bday-' + birth;
    if (token && !['on', 'off', expected].includes(token)) return conflict();
    if (!student && !general &&
        !/^(date of birth|dob|birth date)$/.test(section)) return conflict();
    const date = profile.details?.birthDate;
    if (!date) return abstain('missing', 'No date of birth in this profile.');
    if (!validDetail('birthDate', date)) return conflict();
    if (kind === 'date') return birth === 'date' ?
      reviewOnly(suggest('birthDate', date, 'Confirm date of birth.')) : conflict();
    const options = field.choices?.filter(c => matchesBirthOption(c.text, birth, date));
    if (options?.length !== 1 || !options[0]) return conflict();
    const row = suggest('birthDate', options[0].text, 'Date of birth · Confirm the ' + birth + '.');
    return row.value ? { ...reviewOnly(row), optionId: options[0].id } : row;
  }
  if (token && token !== 'on' && token !== 'off' && !tokenLabels.get(token)?.test(label) &&
      !(token === 'country' && codeLabel.test(label))) return conflict();
  const work = /^(work|employment|professional)( details| information)?$/.test(section);
  const research = /^(research|researcher)( details| information)?$/.test(section);
  const teaching = /^(teacher|teaching|faculty)( details| information)?$/.test(section);
  const text = kind === 'text';
  const d = profile.details;
  const m = profile.modules;
  function reviewOnly(row: Suggestion): Suggestion {
    return row.value ? { ...row, state: 'review' } : row;
  }

  // Only compatible fields that passed all context checks can offer a
  // one-time correction. These answers never create a remembered mapping.
  function editable(row: Suggestion, entry: EntryFormat = 'text'): Suggestion {
    return { ...row, entry };
  }
  function choose(reason: string, entry: EntryFormat, sources: [string, string | undefined][]): Suggestion {
    const alternatives = sources.flatMap(([label, value]) =>
      value && validEntry(entry, value, maxLength) ? [{ label, value }] : []);
    return { ...abstain('review', alternatives.length ? reason : 'No saved answer fits this field.'), entry, alternatives };
  }

  const address = general || section === 'address' || section === 'current address';
  if (kind === 'select' && address && (stateLabel.test(label) || label === 'country')) {
    const key = label === 'country' ? 'country' : 'state';
    const saved = d?.[key];
    if (!saved) return abstain('missing', 'No matching answer in this profile.');
    const matches = field.choices?.filter(c => c.text.toLowerCase() === saved.trim().toLowerCase());
    if (matches?.length !== 1 || !matches[0]) return abstain('review', 'No unique matching address option.');
    return { ...reviewOnly(suggest(key, matches[0].text, 'Confirm current ' + key + '.')), optionId: matches[0].id };
  }
  if (kind === 'select') {
    if (!student || label !== 'graduation year') return conflict();
    const year = d?.gradYear;
    if (!year) return abstain('missing', 'No graduation year.');
    const matches = field.choices?.filter(c => c.text === year);
    if (matches?.length !== 1 || !matches[0]) return conflict();
    return { ...suggest('gradYear', year, 'Education · Exact graduation option.'), optionId: matches[0].id };
  }
  if (kind === 'date' && (general || student)) {
    if (label === 'available date') return reviewOnly(suggest('availableDate', d?.availableDate, 'Confirm availability.'));
  }
  if (kind === 'textarea' && (general || student) && label === 'skills') {
    return reviewOnly(suggest('skills', m?.Skills, 'Check formatting before sharing skills.'));
  }
  if (text && student) {
    if (/^(ssc|class (10|x)) (percentage|marks in %)$/.test(label)) {
      return suggest('school10', d?.school10, 'Education · Class 10 percentage.');
    }
    if (/^(hsc|class (12|xii)|xii) (percentage|marks in %)$/.test(label)) {
      return suggest('school12', d?.school12, 'Education · Class 12 percentage.');
    }
    if (label === 'graduation year') return suggest('gradYear', d?.gradYear, 'Education · Graduation year.');
    if (label === 'degree branch') return suggest('branch', d?.branch, 'Education · Degree branch.');
    if (label === 'institution') return suggest('institution', m?.Education, 'Education · Institution.');
    if (label === 'degree percentage') return abstain('missing', 'No recorded percentage. Grades are never converted.');
    if (/^(usn|university seat number)$/.test(label)) {
      return reviewOnly(suggest('usn', d?.usn, 'Confirm your university seat number.'));
    }
    if (label === 'current cgpa') {
      const records = profile.results.filter(r => r.metric === 'CGPA').sort((a, b) => b.semester - a.semester);
      const latest = records[0];
      if (!latest) return abstain('missing', 'No cumulative record.');
      if (records.some(r => r.scale !== latest.scale)) return conflict();
      return reviewOnly(suggest('currentCGPA', latest.value,
        'Confirm the latest record · Semester ' + latest.semester + ' · CGPA out of ' + latest.scale + '.'));
    }
  }
  if (text && cityLabel.test(label) && /^(current|permanent|mailing) address$/.test(section)) {
    const value = section === 'current address' ? m?.Address :
      section === 'permanent address' ? d?.permanentCity : d?.mailingCity;
    const row = suggest(section, value, 'City from ' + section + '.');
    return editable(label === 'city' ? row : reviewOnly(row));
  }
  if (address && kind === 'textarea' && /^street ?address$/.test(label)) {
    return editable(reviewOnly(suggest('street', d?.street, 'Confirm current address line 1.')));
  }
  if (address && text) {
    if (cityLabel.test(label)) {
      if (d?.permanentCity || d?.mailingCity) {
        return choose('Choose the city for this address.', 'text', [
          ['Current city', m?.Address], ['Permanent city', d.permanentCity], ['Mailing city', d.mailingCity],
        ]);
      }
      return editable(reviewOnly(suggest('currentCity', m?.Address, 'Confirm current city.')));
    }
    if (codeLabel.test(label) || (label === 'country' && (token === 'country' || maxLength === 2))) {
      if (token === 'country-name') return conflict();
      const code = d?.country && countryCode(d.country);
      const row = code ? reviewOnly(suggest('country', code, 'Confirm the two-letter code for your current country.')) :
        abstain('missing', 'Enter a two-letter country code.');
      return editable(row, 'countryCode');
    }
    const parts = [
      [/^(address line 1|address 1|street ?address|address|street)$/, 'street'], [/^(address line 2|address 2)$/, 'street2'],
      [stateLabel, 'state'], [/^country$/, 'country'], [postalLabel, 'postalCode'],
    ] as const;
    const part = parts.find(([question]) => question.test(label));
    if (part) return editable(reviewOnly(suggest(part[1], d?.[part[1]],
      part[1] === 'state' ? 'Confirm current state or province.' : 'Confirm current address.')));
    if (/^(address line 3|address 3)$/.test(label)) return editable(abstain('missing', 'No third address line saved.'));
  }
  if (text && general && label === 'current city') return suggest('currentCity', m?.Address, 'Current address.');
  if (text && general && label === 'preferred city') {
    return suggest('preferredCity', m?.Preferences, 'Location preference.');
  }
  if (text && teaching && label === 'department') return suggest('teaching', m?.Teaching, 'Teaching department.');
  if (text && (general || research) && label === 'research affiliation') {
    return suggest('research', m?.Research, 'Research affiliation.');
  }
  if (text && (general || research) && label === 'applicant orcid') {
    return reviewOnly(suggest('orcid', d?.orcid, 'Confirm researcher identifier.'));
  }
  if ((kind === 'email' || text) && ((label === 'work email' && (work || general)) ||
      (label === 'official email' && work))) return editable(suggest('workEmail', d?.workEmail, 'Work email.'), 'email');
  if (text && work) {
    if (label === 'employer') return suggest('employer', m?.Employment, 'Employment · Employer.');
    if (label === 'job title') return suggest('workTitle', d?.workTitle, 'Employment · Job title.');
    if (label === 'experience in months') return suggest('months', d?.experienceMonths, 'Experience in months.');
  }
  if (!general && !student) return conflict();
  if (text && general) {
    if (/^(first name|given name|forename)$/.test(label)) return editable(suggest('givenName', d?.givenName, 'First name from this profile.'));
    if (/^(last name|surname|family name)$/.test(label)) return editable(suggest('familyName', d?.familyName, 'Last name from this profile.'));
    if (label === 'middle initial') return suggest('middleInitial', d?.middleInitial, 'Saved middle initial.');
    if (label === 'middle name' || label === 'additional name') return editable(abstain('missing', 'Only a middle initial can be saved.'));
    if (/^(company|company name|organization|organisation)$/.test(label)) {
      return editable(reviewOnly(suggest('employer', m?.Employment, 'Confirm the employer.')));
    }
    if (/^(position|job title)$/.test(label)) return reviewOnly(suggest('workTitle', d?.workTitle, 'Confirm the job title.'));
    if (label === 'home phone') return suggest('homePhone', d?.homePhone, 'Saved home phone.');
    if (label === 'work telephone') return suggest('workPhone', d?.workPhone, 'Saved work telephone.');
    if (label === 'cell phone') return reviewOnly(suggest('phone', profile.phone, 'Confirm this is a mobile phone.'));
  }
  if (/^(email|email address|your email|email id)$/.test(label) && (kind === 'email' || text) && (general || student)) {
    const sources: [string, string | undefined][] = [
      ['Personal email', profile.personalEmail], ['College email', profile.collegeEmail], ['Work email', d?.workEmail],
    ];
    const emails = sources.map(([, value]) => value).filter(Boolean);
    if (emails.length > 1) return choose('Several email addresses are available.', 'email', sources);
    const row = suggest('email', emails[0], 'Only email in this profile.');
    return editable(student ? reviewOnly(row) : row, 'email');
  }
  if (text && label === 'skills') return reviewOnly(suggest('skills', m?.Skills, 'Check skill formatting.'));
  if (text && label === 'project title') return reviewOnly(suggest('project', m?.Projects, 'Confirm project.'));
  if (label === 'portfolio url' && (text || kind === 'url') && m?.Social?.startsWith('https://')) {
    return suggest('portfolio', m.Social, 'Portfolio URL.');
  }
  if (/^(website|web site|homepage)$/.test(label) && (text || kind === 'url')) {
    return reviewOnly(suggest('portfolio', m?.Social?.startsWith('https://') ? m.Social : undefined,
      'Confirm the website should be your portfolio URL.'));
  }
  if (/^(full name|applicant name)$/.test(label) && kind === 'text') {
    return suggest('person.fullName', profile.fullName, 'Full name from this profile.');
  }
  if (/^(name|your name|customer name)$/.test(label) && kind === 'text') {
    return editable(reviewOnly(suggest('person.fullName', profile.fullName, 'Confirm this asks for your full name.')));
  }
  if (/^(phone|phone number|phone no|mobile|mobile number|mobile no|tel|telephone|telephone number)$/.test(label) &&
      (kind === 'text' || kind === 'tel')) {
    return editable(suggest('contact.phone', profile.phone, 'Phone from this profile.'));
  }
  if (/^(college|institutional|university|personal) email( address)?$/.test(label)) {
    if (kind !== 'email' && kind !== 'text') return conflict();
    if (label.startsWith('personal')) {
      return editable(suggest('contact.personalEmail', profile.personalEmail, 'Personal email from this profile.'), 'email');
    }
    if (!student && (section || label.startsWith('institutional'))) return conflict();
    return editable(suggest('contact.collegeEmail', profile.collegeEmail, 'College email from this profile.'), 'email');
  }
  const academic = label.replace(/^(semester|sem) ([1-9][0-9]?) (sgpa|cgpa)$/, '$3 semester $2');
  const term = /^(cgpa|sgpa) (?:through |up to )?(?:semester|sem) ([1-9][0-9]?)$/.exec(academic);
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
