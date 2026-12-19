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
  collegeEmail?: string;
  personalEmail?: string;
  results: readonly { semester: number; metric: 'CGPA' | 'SGPA'; scale: number; value: string }[];
};
