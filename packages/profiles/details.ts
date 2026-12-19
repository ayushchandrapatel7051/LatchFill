import type { DetailKey, ModuleKey, Profile } from '../contracts';

export const details: Record<DetailKey, [ModuleKey, string]> = {
  givenName: ['Address', 'First name'],
  familyName: ['Address', 'Last name'],
  middleInitial: ['Address', 'Middle initial'],
  homePhone: ['Address', 'Home phone'],
  workPhone: ['Employment', 'Work telephone'],
  street: ['Address', 'Current address line 1'],
  street2: ['Address', 'Current address line 2'],
  state: ['Address', 'Current state / province'],
  country: ['Address', 'Current country'],
  postalCode: ['Address', 'Current postal code'],
  school10: ['Education', 'Class 10 percentage'],
  school12: ['Education', 'Class 12 percentage'],
  usn: ['Education', 'University seat number'],
  gradYear: ['Education', 'Graduation year'],
  branch: ['Education', 'Degree branch'],
  workEmail: ['Employment', 'Work email'],
  workTitle: ['Employment', 'Job title'],
  experienceMonths: ['Employment', 'Experience in months'],
  permanentCity: ['Address', 'Permanent city'],
  mailingCity: ['Address', 'Mailing city'],
  birthDate: ['Address', 'Date of birth (YYYY-MM-DD)'],
  availableDate: ['Preferences', 'Available date (YYYY-MM-DD)'],
  orcid: ['Research', 'ORCID'],
};
export const detailKeys = Object.keys(details) as DetailKey[];
export function validDetail(key: DetailKey, value: string) {
  if (typeof value !== 'string' || value.length > 256 || /[\u0000-\u001f]/.test(value)) return false;
  if (!value) return true;
  switch (key) {
    case 'birthDate': case 'availableDate': {
      if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(value + 'T00:00:00Z');
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }
    case 'school10': case 'school12':
      return /^\d{1,3}(\.\d+)?$/.test(value) && Number(value) <= 100;
    case 'gradYear': return /^[12]\d{3}$/.test(value);
    case 'experienceMonths': return /^\d{1,4}$/.test(value);
    case 'workEmail': return /^[^\s@]+@[^\s@]+$/.test(value);
    default: return !!value.trim();
  }
}
export function validResults(results: Profile['results']) {
  if (results.length > 100) return false;
  const keys = new Set<string>();
  for (const r of results) {
    if (!Number.isInteger(r.semester) || r.semester < 1 || r.semester > 99 ||
        (r.metric !== 'CGPA' && r.metric !== 'SGPA') || (r.scale !== 4 && r.scale !== 10) ||
        r.value.length > 12 || !/^\d{1,2}(\.\d+)?$/.test(r.value) || Number(r.value) > r.scale) return false;
    const key = [r.metric, r.semester, r.scale].join('/');
    if (keys.has(key)) return false;
    keys.add(key);
  }
  return true;
}
