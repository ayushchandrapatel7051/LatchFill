import { countryOf, sameCountry, sameState } from './country';
import { birthNumber, birthPart, birthSection, formatDate, formatPart, optionNumber, optionsPart, parseFormat, splitFormat } from './dates';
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
  if (format === 'countryCode') return /^[A-Za-z]{2}$/.test(value) && !!countryOf(value);
  return true;
}

const cityLabel = /^(city|address ?level ?2)$/;
const stateLabel = /^(state|province|state ?\/ ?province|address ?level ?1)$/;
const postalLabel = /^(zip|zip code|postal ?code|postcode|zip ?\/ ?postal code|pin ?code|postal pin code)$/;
const countryLabel = /^(country|country ?\/ ?region|country or region)$/;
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
    .replace(/\((?:required|optional|mandatory)\)/g, ' ').replace(/\.(?=\s|$)/g, ' ')
    .replace(/[\s:*,?]+/g, ' ').trim();
}

// Other wordings of questions the matcher already knows. A label made of
// alternatives, such as "Town / City" or "Last name / Surname", counts only
// when every alternative asks the same question.
const aliases = new Map([
  ['given names', 'first name'], ['given name(s)', 'first name'], ['first name(s)', 'first name'],
  ['forenames', 'first name'], ['forename(s)', 'first name'], ['family name(s)', 'last name'],
  ['first and last name', 'full name'], ['first & last name', 'full name'],
  ['contact email', 'email'], ['contact email address', 'email'], ['your email address', 'email'], ['email id', 'email'],
  ['mobile no', 'mobile number'], ['mobile phone', 'mobile'], ['mobile phone number', 'mobile number'],
  ['contact number', 'phone number'], ['contact no', 'phone number'], ['contact phone', 'phone number'],
  ['cell', 'cell phone'], ['cellphone', 'cell phone'], ['cell number', 'cell phone'], ['cell phone number', 'cell phone'],
  ['surname', 'last name'], ['given name', 'first name'], ['forename', 'first name'], ['family name', 'last name'],
  ['town', 'city'], ['street address line 1', 'address line 1'], ['street address line 2', 'address line 2'],
  ['street address 1', 'address line 1'], ['street address 2', 'address line 2'], ['address line1', 'address line 1'],
  ['address line2', 'address line 2'], ['province', 'state'],
  ['pincode', 'pin code'], ['zip', 'zip code'], ['country / region', 'country'], ['country/region', 'country'],
  ['country or region', 'country'], ['state / province / region', 'state'], ['state/province/region', 'state'],
  ['designation', 'job title'], ['current job title', 'job title'], ['current employer', 'employer'],
  ['current company', 'employer'], ['personal website', 'website'], ['website url', 'website'],
  ['personal web site', 'website'], ['portfolio', 'portfolio url'], ['portfolio link', 'portfolio url'],
  ['portfolio website', 'portfolio url'], ['college', 'institution'], ['university', 'institution'],
  ['college name', 'institution'], ['university name', 'institution'], ['name of institution', 'institution'],
  ['institution name', 'institution'], ['institute', 'institution'], ['year of graduation', 'graduation year'],
  ['year of passing', 'graduation year'], ['passing year', 'graduation year'], ['passout year', 'graduation year'],
]);
const secondLine = /^(?:address line 2|address 2|apartment|apt|suite|flat)(?: (?:apartment|apt|suite|unit|building|floor|number|no))*(?: etc)?$/;
function canonical(label: string): string {
  // "Your first name" asks the same as "First name". "Your name" and "Your email" keep their own rules.
  const text = /^your (?!name$|email$)/.test(label) ? label.slice(5) : label;
  const one = (part: string) => aliases.get(part) ?? (secondLine.test(part) ? 'address line 2' : part);
  if (one(text) !== text) return one(text);
  // "Unit" alone can mean a business unit. Next to "Apt" or "Suite" it is part of the address.
  const parts = text.split(/ ?\/ ?| or /).map(part => /^(unit|building|floor)$/.test(part) ? 'address line 2' : one(part));
  return parts.length > 1 && parts.every(part => part === parts[0]) ? parts[0]! : text === label ? text : canonical(text);
}

// A placeholder that only shows an example answer does not ask another question.
function example(hint: string, label: string) {
  if (/^(?:e\.?g\.?|eg|ex|example|for example|such as)\b/.test(hint)) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hint)) return /email/.test(label);
  return /^\+?[\d\s().-]{3,}$/.test(hint) && /phone|mobile|tel|cell|number|zip|postal|post ?code|pin ?code|year/.test(label);
}
const dateHint = (hint: string) => !!parseFormat(hint) || /^(d{1,2}|m{1,2}|yy|yyyy)$/.test(hint);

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

export function decide(field: Field, profile: Profile): Suggestion {
  const notes: Notes = {};
  const result = match(field, profile, notes);
  // A saved answer may still belong to someone else on this form. Say so on
  // every offer, and never preselect one.
  const doubt = field.about ? ' Check who “' + field.about + '” asks about.' :
    field.repeated ? ' The form asks this more than once. Check whose answer it needs.' :
    field.dialCode && result.value?.startsWith('+') ? ' The country code may belong in the separate field.' : '';
  if (doubt && (result.value || result.alternatives?.length)) {
    return { ...result, state: result.state === 'ready' ? 'review' : result.state, reason: result.reason + doubt };
  }
  if (result.state !== 'ready') return result;
  if (field.adjacent) return { ...result, state: 'review', reason: result.reason + ' Confirm the adjacent label.' };
  if (field.labelSource === 'placeholder') {
    return { ...result, state: 'review', reason: result.reason + ' Confirm the field. Its only label is placeholder text.' };
  }
  if (field.labelSource === 'aria-label') {
    return { ...result, state: 'review', reason: result.reason + ' Confirm the field. It has no visible label.' };
  }
  if (field.labelSource === 'aria-labelledby') {
    return { ...result, state: 'review', reason: result.reason + ' Confirm the field. Its label is linked text, not a label element.' };
  }
  if (field.description) {
    return { ...result, state: 'review', reason: result.reason + ' Read the help text on the page.' };
  }
  // An example placeholder can show another format, such as a local number.
  if (notes.example) {
    return { ...result, state: 'review', reason: result.reason + ' The page shows an example answer. Check the format.' };
  }
  // The more specific reasons above come first. Every one of them is unchecked.
  if (field.mixedPayment) return { ...result, state: 'review', reason: result.reason + ' Confirm for this mixed payment form.' };
  return result;
}

type Notes = { example?: true };
function match(field: Field, profile: Profile, notes: Notes): Suggestion {
  const { handle, kind, maxLength } = field;
  const [rawLabel, rawSection, hint, token] = [normalize(field.label), normalize(field.section),
    normalize(field.hint), normalize(field.autocomplete)] as const;
  const evidence = [rawLabel, rawSection].filter(Boolean);
  let label = canonical(rawLabel === token ? literalLabels.get(token) ?? rawLabel : rawLabel);
  if (field.labelSource === 'placeholder' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(label) &&
      (kind === 'email' || token === 'email')) label = 'email';
  let section = rawSection;
  // A group named "Name" with parts such as "First" and "Last".
  const namePart = /^(first|given|last|family|middle)( name)?$/.exec(label);
  if (namePart && /^(name|full name|your name|applicant name)$/.test(section)) {
    label = { first: 'first name', given: 'first name', last: 'last name', family: 'last name', middle: 'middle name' }[namePart[1]!]!;
    section = '';
  }
  // "Full name (as on certificate)" still asks for the name, with a caveat.
  const qualified = / \(as (?:on|in|per|shown on|written on) [^)]*\)$/.exec(label);
  if (qualified && /^(full name|name)/.test(label)) label = label.slice(0, qualified.index);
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
  const birth = (kind === 'select' || kind === 'date' || kind === 'text') && birthPart(label, section, token);
  if (hint && !restates(hint, rawLabel) && !restates(hint, label) && !(birth && dateHint(hint))) {
    if (!example(hint, label)) return conflict();
    notes.example = true;
  }
  const general = !section || /^(contact|personal|applicant|volunteer)( registration| details| information)?$/.test(section);
  if (birth) {
    const expected = birth === 'date' ? 'bday' : 'bday-' + birth;
    if (token && !['on', 'off', expected].includes(token)) return conflict();
    if (!student && !general && !birthSection(section)) return conflict();
    const date = profile.details?.birthDate;
    if (!date) return abstain('missing', 'No date of birth in this profile.');
    if (!validDetail('birthDate', date)) return conflict();
    if (kind === 'date') return birth === 'date' ?
      reviewOnly(suggest('birthDate', date, 'Confirm date of birth.')) : conflict();
    if (kind === 'text') {
      if (birth !== 'date') {
        const value = formatPart(date, birth, hint);
        return value ? reviewOnly(suggest('birthDate', value, 'Date of birth · Confirm the ' + birth + '.')) : conflict();
      }
      // Use only a format the field states. Never guess day and month order.
      const stated = splitFormat(label)[1];
      const shown = parseFormat(hint) ? hint : undefined;
      if (stated && shown && stated !== shown) return conflict();
      const format = parseFormat(shown ?? stated ?? '');
      if (!format) return abstain('review', 'The field does not show its date format. Enter it on the site.');
      return reviewOnly(suggest('birthDate', formatDate(date, format),
        'Date of birth · Written as ' + (shown ?? stated)!.toUpperCase() + '. Confirm.'));
    }
    // A select labelled for the whole date shows which part it holds through its options.
    const texts = field.choices?.map(c => c.text) ?? [];
    const listed = optionsPart(texts);
    const part = birth === 'date' && !texts.includes(date) ? listed : birth;
    if (!part || (part !== 'date' && listed && listed !== part)) return conflict();
    const options = field.choices?.filter(c => part === 'date' ? c.text === date :
      optionNumber(c.text, part) === birthNumber(date, part));
    if (options?.length !== 1 || !options[0]) return conflict();
    const row = suggest('birthDate', options[0].text, 'Date of birth · Confirm the ' + part + '.');
    return row.value ? { ...reviewOnly(row), optionId: options[0].id } : row;
  }
  if (token && token !== 'on' && token !== 'off' && !tokenLabels.get(token)?.test(label) &&
      !(token === 'country' && codeLabel.test(label))) return conflict();
  if (qualified && !/^(full name|name)$/.test(label)) return conflict();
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
  if (kind === 'select' && address && (stateLabel.test(label) || countryLabel.test(label))) {
    const key = countryLabel.test(label) ? 'country' : 'state';
    const saved = d?.[key];
    if (!saved) return abstain('missing', 'No matching answer in this profile.');
    // Prefer the exact name. Otherwise allow one option that names the same
    // place another way, such as "USA", "IL" or "Illinois (IL)".
    const exact = field.choices?.filter(c => c.text.toLowerCase() === saved.trim().toLowerCase()) ?? [];
    const matches = exact.length ? exact : field.choices?.filter(c => key === 'country' ?
      sameCountry(c.text, saved) : sameState(c.text, saved, d?.country));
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
      const code = d?.country && countryOf(d.country);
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
    if (/^(company|company name|organization|organisation|employer)$/.test(label)) {
      return editable(reviewOnly(suggest('employer', m?.Employment, 'Confirm the employer.')));
    }
    if (/^(position|job title)$/.test(label)) return reviewOnly(suggest('workTitle', d?.workTitle, 'Confirm the job title.'));
  }
  if ((kind === 'tel' || text) && general) {
    if (label === 'home phone') return suggest('homePhone', d?.homePhone, 'Saved home phone.');
    if (label === 'work telephone') return suggest('workPhone', d?.workPhone, 'Saved work telephone.');
    if (label === 'cell phone') return reviewOnly(suggest('phone', profile.phone, 'Confirm this is a mobile phone.'));
  }
  const confirming = /^(confirm|re-?enter|retype|repeat) (your )?email( address)?$/.test(label);
  if ((confirming || /^(email|email address|your email)$/.test(label)) && (kind === 'email' || text) && (general || student)) {
    const sources: [string, string | undefined][] = [
      ['Personal email', profile.personalEmail], ['College email', profile.collegeEmail], ['Work email', d?.workEmail],
    ];
    const emails = sources.map(([, value]) => value).filter(Boolean);
    if (emails.length > 1) return choose('Several email addresses are available.', 'email', sources);
    const row = suggest('email', emails[0], confirming ? 'Confirm the repeated email.' : 'Only email in this profile.');
    return editable(student || confirming ? reviewOnly(row) : row, 'email');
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
    const row = suggest('person.fullName', profile.fullName, 'Full name from this profile.');
    return qualified && row.value ? reviewOnly({ ...row, reason: 'Confirm the name matches ' + qualified[0].trim() + '.' }) : row;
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
