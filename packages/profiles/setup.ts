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

export function safeLabel(label: string) {
  const normalized = label.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
  return !!normalized && label.length <= 80 &&
    !/password|passcode|pin|otp|onetime|auth|secret|token|verification|security|captcha|card|bank|iban|routing|account|payment|cvv|cvc|passport|licen[cs]e|aadha|tax|pan|ssn|nationalid|government|health|medical|disabil|diagnosis|insurance|consent|agree|signature|legal|eligib|birth/.test(normalized);
}
