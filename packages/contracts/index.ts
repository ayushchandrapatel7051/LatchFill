export type Decision = {
  handle: string;
  state: 'ready' | 'review' | 'missing' | 'skip';
  factKey?: string;
  reason: string;
  evidence: string[];
};

export type Profile = {
  id: string;
  title: string;
  fullName?: string;
  phone?: string;
  custom?: readonly CustomFact[];
  bindings?: readonly Binding[];
  modules?: Readonly<Partial<Record<ModuleKey, string>>>;
  collegeEmail?: string;
  personalEmail?: string;
  results: readonly { semester: number; metric: 'CGPA' | 'SGPA'; scale: number; value: string }[];
};

export type CustomFact = { id: string; label: string; value: string };
export type ModuleKey = 'Education' | 'Employment' | 'Skills' | 'Projects' | 'Preferences'
  | 'Teaching' | 'Research' | 'Business' | 'Address' | 'Social';

export type Binding = {
  origin: string;
  fingerprint: string;
  adapter: 1;
  customId: string;
  created: string;
};
