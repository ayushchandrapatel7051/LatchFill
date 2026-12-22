import type { Snapshot } from './fields';
export type { Field, Snapshot } from './fields';

export function validScan(raw: unknown): raw is Snapshot {
  if (!raw || typeof raw !== 'object' || Object.keys(raw).length !== 4) return false;
  const scan = raw as Snapshot;
  if (!Array.isArray(scan.fields) || scan.fields.length > 100 ||
      typeof scan.truncated !== 'boolean' ||
      ![scan.protectedCount, scan.skipped].every(n => Number.isInteger(n) && n >= 0) ||
      scan.fields.length + scan.protectedCount + scan.skipped > 500 ||
      new TextEncoder().encode(JSON.stringify(raw)).length > 262144) return false;
  const handles = new Set<string>();
  for (const field of scan.fields) {
    if (!field || typeof field !== 'object' || Object.keys(field).length !== 7 + Number('adjacent' in field) + Number('fingerprint' in field) + Number('choices' in field) +
          Number('labelSource' in field) + Number('mixedPayment' in field) + Number('description' in field) +
          Number('about' in field) + Number('repeated' in field) + Number('dialCode' in field) ||
        ('about' in field && (typeof field.about !== 'string' || !field.about.trim() || field.about.length > 160)) ||
        ('repeated' in field && field.repeated !== true) || ('dialCode' in field && field.dialCode !== true) ||
        ('adjacent' in field && field.adjacent !== true) ||
        ('mixedPayment' in field && (field.mixedPayment !== true || 'fingerprint' in field)) ||
        ('labelSource' in field && (!['placeholder', 'aria-label', 'aria-labelledby'].includes(field.labelSource as string) ||
          'adjacent' in field || 'fingerprint' in field || (field.kind === 'select' && field.labelSource === 'placeholder'))) ||
        ('description' in field && (typeof field.description !== 'string' || !field.description.trim() ||
          field.description.length > 160 || 'fingerprint' in field)) ||
        ('fingerprint' in field && (typeof field.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(field.fingerprint))) ||
        typeof field.handle !== 'string' || !/^[a-f0-9-]{36}$/.test(field.handle) ||
        handles.has(field.handle) || !['email', 'text', 'tel', 'url', 'number', 'date', 'textarea', 'select', 'radio'].includes(field.kind) ||
        !Number.isSafeInteger(field.maxLength) || field.maxLength < -1 ||
        ![field.label, field.section, field.hint, field.autocomplete].every(
          s => typeof s === 'string' && s.length <= 160) || !field.label.trim()) return false;
    if (field.kind === 'select' || field.kind === 'radio') {
      const [fewest, most] = field.kind === 'radio' ? [2, 12] : [1, 150];
      if (!Array.isArray(field.choices) || field.choices.length < fewest || field.choices.length > most) return false;
      for (const option of field.choices) {
        if (!option || Object.keys(option).length !== 2 || typeof option.id !== 'string' ||
            !/^[a-f0-9-]{36}$/.test(option.id) || handles.has(option.id) ||
            typeof option.text !== 'string' || !option.text.trim() || option.text.length > 120) return false;
        handles.add(option.id);
      }
    } else if ('choices' in field) return false;
    if (handles.has(field.handle)) return false;
    handles.add(field.handle);
  }
  return true;
}
