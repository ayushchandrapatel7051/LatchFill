export type Field = {
  handle: string;
  adjacent?: true;
  /** Address/contact field in a clearly separated part of a mixed card form. */
  mixedPayment?: true;
  /** The control has no label element; its label text came from this weaker source. */
  labelSource?: 'placeholder' | 'aria-label' | 'aria-labelledby';
  /** Help text linked with aria-describedby. Shown as evidence; the answer needs confirmation. */
  description?: string;
  /** A heading above the field that may ask about someone else, such as "Passenger 2". */
  about?: string;
  /** The same question appears again in the same part of the form. */
  repeated?: true;
  /** A country calling code is chosen in a separate control beside this one. */
  dialCode?: true;
  fingerprint?: string;
  /** A radio field is one question; its choices are the buttons. */
  kind: 'email' | 'text' | 'tel' | 'url' | 'number' | 'date' | 'textarea' | 'select' | 'radio';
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
