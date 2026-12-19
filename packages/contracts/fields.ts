export type Field = {
  handle: string;
  fingerprint?: string;
  kind: 'email' | 'text' | 'tel' | 'url';
  label: string;
  section: string;
  hint: string;
  autocomplete: string;
  maxLength: number;
};

export type Snapshot = {
  fields: Field[];
  protectedCount: number;
  skipped: number;
  truncated: boolean;
};
