export type Field = {
  handle: string;
  adjacent?: true;
  fingerprint?: string;
  kind: 'email' | 'text' | 'tel' | 'url' | 'date' | 'textarea' | 'select';
  choices?: { id: string; text: string }[];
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
