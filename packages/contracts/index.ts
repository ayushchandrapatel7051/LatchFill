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
  details?: Partial<Record<DetailKey, string>>;
  phone?: string;
  custom?: readonly CustomFact[];
  bindings?: readonly Binding[];
  modules?: Readonly<Partial<Record<ModuleKey, string>>>;
  collegeEmail?: string;
  personalEmail?: string;
  /** Degrees, jobs and projects besides the main ones above. */
  degrees?: readonly Degree[];
  jobs?: readonly Job[];
  projects?: readonly Project[];
  /** Longer answers to open questions, such as "Tell us about yourself". */
  answers?: readonly LongAnswer[];
  /** Sites where this profile opens without asking. Stored only in the encrypted vault. */
  sites?: readonly string[];
  results: readonly { semester: number; metric: 'CGPA' | 'SGPA'; scale: number; value: string }[];
};

export type Degree = { id: string; institution: string; degree: string; branch: string; gradYear: string };
export type Job = { id: string; employer: string; title: string };
export type Project = { id: string; title: string; link: string; summary: string };
export type LongAnswer = { id: string; question: string; text: string };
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

export type DetailKey = 'givenName' | 'familyName' | 'middleName' | 'middleInitial' | 'degree' | 'linkedin' | 'github' | 'homePhone' | 'workPhone' | 'street' | 'street2' | 'state' | 'country' | 'postalCode' | 'school10' | 'school12' | 'usn' | 'gradYear' | 'branch' | 'workEmail'
  | 'workTitle' | 'experienceMonths' | 'permanentCity' | 'mailingCity' | 'orcid' | 'birthDate' | 'availableDate';

/** One place in a profile that can hold a typed answer. */
export type Slot = 'fullName' | 'phone' | 'personalEmail' | 'collegeEmail' | DetailKey | `section:${ModuleKey}`;
