import type { Decision, Profile } from '../contracts';
import type { Field } from '../contracts/fields';

export function initiallySelected(decision: Decision): boolean {
  return decision.state === 'ready';
}


export type Suggestion = Decision & { value?: string; optionId?: string };

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/e-mail/g, 'email')
    .replace(/[\s:*,?]+/g, ' ').trim();
}

export function decide(field: Field, profile: Profile): Suggestion {
  const result = match(field, profile);
  if (field.adjacent && result.state === 'ready') {
    return { ...result, state: 'review', reason: result.reason + ' Confirm the adjacent label.' };
  }
  return result;
}

function match(field: Field, profile: Profile): Suggestion {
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
  if (/password|otp|one.time|payment|card|consent|agree|terms|medical|government|legal|verification|security|bank|tax|captcha/.test(
    [label, section, hint, token].join(' '))) return abstain('skip', 'Protected field.');
  if (!label) return abstain('skip', 'No label.');
  const student = /^(student|education|academic|college)( details| information)?$/.test(section);
  const conflict = () => abstain('review', 'Check the field context and format.');
  if (hint && hint !== label) return conflict();
  if (token && !(kind === 'date' && token === 'bday' && label === 'date of birth') && token !== 'on' && token !== 'off' && !((token === 'email' && label.includes('email')) ||
      (token === 'name' && label === 'full name') || (token === 'tel' && /^(phone|mobile)/.test(label)))) {
    return conflict();
  }
  const general = !section || /^(contact|personal|applicant|volunteer)( registration| details| information)?$/.test(section);
  const work = /^(work|employment|professional)( details| information)?$/.test(section);
  const research = /^(research|researcher)( details| information)?$/.test(section);
  const teaching = /^(teacher|teaching|faculty)( details| information)?$/.test(section);
  const text = kind === 'text';
  const d = profile.details;
  const m = profile.modules;
  function reviewOnly(row: Suggestion): Suggestion {
    return row.value ? { ...row, state: 'review' } : row;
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
    if (label === 'date of birth') return reviewOnly(suggest('birthDate', d?.birthDate, 'Confirm date of birth.'));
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
  if (text && label === 'city' && /^(current|permanent|mailing) address$/.test(section)) {
    const value = section === 'current address' ? m?.Address :
      section === 'permanent address' ? d?.permanentCity : d?.mailingCity;
    return suggest(section, value, 'City from ' + section + '.');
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
      (label === 'official email' && work))) return suggest('workEmail', d?.workEmail, 'Work email.');
  if (text && work) {
    if (label === 'employer') return suggest('employer', m?.Employment, 'Employment · Employer.');
    if (label === 'job title') return suggest('workTitle', d?.workTitle, 'Employment · Job title.');
    if (label === 'experience in months') return suggest('months', d?.experienceMonths, 'Experience in months.');
  }
  if (!general && !student) return conflict();
  if (text && general) {
    if (label === 'first name') return suggest('givenName', d?.givenName, 'First name from this profile.');
    if (label === 'last name') return suggest('familyName', d?.familyName, 'Last name from this profile.');
    if (label === 'middle initial') return suggest('middleInitial', d?.middleInitial, 'Saved middle initial.');
    if (label === 'company') return reviewOnly(suggest('employer', m?.Employment, 'Confirm the employer.'));
    if (label === 'position') return reviewOnly(suggest('workTitle', d?.workTitle, 'Confirm the job title.'));
    if (label === 'home phone') return suggest('homePhone', d?.homePhone, 'Saved home phone.');
    if (label === 'work telephone') return suggest('workPhone', d?.workPhone, 'Saved work telephone.');
    if (label === 'cell phone') return reviewOnly(suggest('phone', profile.phone, 'Confirm this is a mobile phone.'));
    if (label === 'city' && m?.Address && !d?.permanentCity && !d?.mailingCity) {
      return reviewOnly(suggest('currentCity', m.Address, 'Confirm current city.'));
    }
    const address = [
      ['address line 1', 'street'], ['address line 2', 'street2'], ['state / province', 'state'],
      ['country', 'country'], ['zip', 'postalCode'], ['postal code', 'postalCode'],
    ] as const;
    const part = address.find(([question]) => label === question);
    if (part) return reviewOnly(suggest(part[1], d?.[part[1]], 'Confirm current address.'));
  }
  if (label === 'email' && (kind === 'email' || text) && general) {
    const emails = [profile.personalEmail, profile.collegeEmail, d?.workEmail].filter(Boolean);
    if (emails.length > 1) return abstain('review', 'Several email addresses are available.');
    return suggest('email', emails[0], 'Only email in this profile.');
  }
  if (text && label === 'skills') return reviewOnly(suggest('skills', m?.Skills, 'Check skill formatting.'));
  if (text && label === 'project title') return reviewOnly(suggest('project', m?.Projects, 'Confirm project.'));
  if (label === 'portfolio url' && (text || kind === 'url') && m?.Social?.startsWith('https://')) {
    return suggest('portfolio', m.Social, 'Portfolio URL.');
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
