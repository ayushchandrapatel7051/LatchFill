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
    if (!field || typeof field !== 'object' || Object.keys(field).length !== ('fingerprint' in field ? 8 : 7) ||
        ('fingerprint' in field && (typeof field.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(field.fingerprint))) ||
        typeof field.handle !== 'string' || !/^[a-f0-9-]{36}$/.test(field.handle) ||
        handles.has(field.handle) || !['email', 'text', 'tel', 'url'].includes(field.kind) ||
        !Number.isSafeInteger(field.maxLength) || field.maxLength < -1 ||
        ![field.label, field.section, field.hint, field.autocomplete].every(
          s => typeof s === 'string' && s.length <= 160) || !field.label.trim()) return false;
    handles.add(field.handle);
  }
  return true;
}
