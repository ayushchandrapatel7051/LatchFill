import type { ModuleKey } from '../contracts';

export const roles = {
  Student: ['Education', 'Projects', 'Skills'],
  'Job seeker': ['Education', 'Employment', 'Skills', 'Projects', 'Preferences'],
  'Working professional': ['Employment', 'Skills'],
  'Teacher or professor': ['Teaching', 'Education', 'Employment'],
  Researcher: ['Research', 'Education', 'Projects'],
  'Business owner': ['Business', 'Employment'],
  Freelancer: ['Projects', 'Skills', 'Business', 'Preferences'],
  'General user': [],
  'Custom profile': [],
} satisfies Record<string, ModuleKey[]>;

export type Role = keyof typeof roles;
export const roleList = Object.keys(roles) as Role[];
export const modules: Record<ModuleKey, string> = {
  Education: 'Institution',
  Employment: 'Employer',
  Skills: 'Skills',
  Projects: 'Project title',
  Preferences: 'Preferred city',
  Teaching: 'Teaching department',
  Research: 'Research affiliation',
  Business: 'Business name',
  Address: 'Current city',
  Social: 'Portfolio URL',
};

export function sections(selected: Role[], extra: ModuleKey[]) {
  return [...new Set<ModuleKey>(['Address', 'Social', ...selected.flatMap(role => roles[role]), ...extra])];
}

// Questions that stay with the user even when a saved label happens to match.
// The scanner already leaves most of these out; this is an independent check.
export function protectedText(...parts: string[]) {
  return /password|passcode|\botp\b|one.time|payment|\bcards?\b|cardholder|debit|credit|\bcv[vc]\b|\bcc-|consent|\bagree|\bterms\b|medical|government|legal|verification|security|\bbank|\btax(?:es|payer|ation)?\b|captcha/i
    .test(parts.join(' '));
}

export function safeLabel(label: string) {
  const words = label.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const joined = words.replaceAll(' ', '');
  // Short words are checked on their own, so "Company size" is not read as PAN.
  // Letters spelled out, as in "P.A.N", count as one word.
  const spelled = words.replace(/\b[a-z0-9](?: [a-z0-9]\b)+/g, run => run.replaceAll(' ', ''));
  return !!joined && label.length <= 80 && !/\b(?:pin|pan|otp|tax|ssn|auth|cards?|bank)\b/.test(spelled) &&
    !/password|passcode|onetime|authent|authori[sz]|secret|token|verification|security|captcha|cardn|creditc|debitc|pancard|pannumber|taxid|bankacc|iban|routing|account|payment|cvv|cvc|passport|licen[cs]e|aadha|nationalid|government|health|medical|disabil|diagnosis|insurance|consent|agree|signature|legal|eligib|birth/.test(joined);
}
