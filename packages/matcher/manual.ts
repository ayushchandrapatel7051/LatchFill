import type { Profile } from '../contracts';
import type { Field } from '../contracts/fields';

// Start with explicit, low-risk purposes. Unknown or protected questions stay
// manual on the site and cannot become a route around the scanner.
export function manualAllowed(field: Field) {
  if (field.kind !== 'text' || field.hint || !['', 'on', 'off'].includes(field.autocomplete)) return false;
  if (!/^(|club membership|contact|personal|applicant|student|volunteer registration|volunteer|preferences)( details| information)?$/i.test(field.section)) return false;
  return /^(preferred city|current city|member reference|club code|preferred editor|portfolio|project title|department|skills|full name|applicant name)$/i.test(field.label);
}

export function remembered(profile: Profile, field: Field, origin: string) {
  if (!manualAllowed(field) || !field.fingerprint) return;
  const match = profile.bindings?.find(b => b.origin === origin && b.adapter === 1 &&
    b.fingerprint === field.fingerprint);
  if (!match) return;
  const fact = profile.custom?.find(c => c.id === match.customId);
  if (fact && (field.maxLength < 0 || fact.value.length <= field.maxLength)) return fact;
}
