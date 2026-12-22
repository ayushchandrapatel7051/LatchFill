import type { Profile } from '../contracts';
import type { Field } from '../contracts/fields';
import { protectedText } from './saved';

// Questions the user may answer by typing or by choosing a saved detail. The
// scanner has already left out protected fields. A field that may ask about
// somebody else, or that only accepts its own options, stays on the site.
export function manualAllowed(field: Field) {
  return !['select', 'radio', 'date'].includes(field.kind) && !field.about &&
    ['', 'on', 'off', 'url'].includes(field.autocomplete) &&
    !protectedText(field.label, field.section, field.hint);
}

export function remembered(profile: Profile, field: Field, origin: string) {
  if (!manualAllowed(field) || !field.fingerprint) return;
  const match = profile.bindings?.find(b => b.origin === origin && b.adapter === 1 &&
    b.fingerprint === field.fingerprint);
  if (!match) return;
  const fact = profile.custom?.find(c => c.id === match.customId);
  if (fact && (field.maxLength < 0 || fact.value.length <= field.maxLength)) return fact;
}
