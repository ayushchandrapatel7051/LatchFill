import type { CustomFact, Profile } from '../contracts';
import type { Field } from '../contracts/fields';

// Fields that stay with the user even when a saved label happens to match. The
// scanner already leaves most of these out; this is the matcher's own check.
export function protectedText(...parts: string[]) {
  return /password|passcode|\botp\b|one.time|payment|\bcards?\b|cardholder|debit|credit|\bcv[vc]\b|\bcc-|consent|\bagree|\bterms\b|medical|government|legal|verification|security|\bbank|\btax(?:es|payer|ation)?\b|captcha/i
    .test(parts.join(' '));
}

const filler = new Set(['your', 'my', 'the', 'a', 'an', 'of', 'in', 'is', 'are', 'you', 'what', 'do', 'have',
  'please', 'enter', 'provide', 'type', 'mention', 'specify', 'required', 'optional', 'mandatory', 'if', 'any']);
const synonyms = new Map([['ctc', 'salary'], ['compensation', 'salary'], ['remuneration', 'salary'],
  ['expectation', 'expected'], ['desired', 'expected'], ['present', 'current'], ['no', 'number'], ['num', 'number'],
  ['mobile', 'phone'], ['telephone', 'phone'], ['organisation', 'organization'], ['whats', 'what']]);
const linked = /^(?:linkedin|github|gitlab|bitbucket|twitter|instagram|facebook|behance|dribbble|kaggle|leetcode|hackerrank|codechef|codeforces|stackoverflow|medium|youtube|scholar|portfolio|website|blog)$/;

/** The words that decide what a short question asks, in a fixed order. */
export function questionKey(text: string) {
  const words = text.normalize('NFKC').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/['’.]/g, '')
    .replace(/linked in\b/g, 'linkedin').replace(/git hub\b/g, 'github').split(/[^\p{L}\p{N}+#%]+/u).filter(Boolean)
    .map(word => word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word)
    .map(word => synonyms.get(word) ?? word).filter(word => !filler.has(word));
  const site = words.some(word => linked.test(word));
  return [...new Set(site ? words.filter(word => !/^(?:profile|url|link|page|account|handle|address)$/.test(word)) : words)]
    .sort().join(' ');
}

const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s.]+/g, ' ').trim();

/** The value this control can take, or nothing when the saved text does not fit it. */
export function fit(field: Field, value: string): { value: string; optionId?: string } | undefined {
  if (field.kind === 'select' || field.kind === 'radio') {
    const options = field.choices?.filter(choice => plain(choice.text) === plain(value)) ?? [];
    return options.length === 1 && options[0] ? { value: options[0].text, optionId: options[0].id } : undefined;
  }
  if (field.maxLength >= 0 && value.length > field.maxLength) return;
  if (field.kind !== 'textarea' && /[\r\n]/.test(value)) return;
  if (field.kind === 'number' && !/^-?\d+(\.\d+)?$/.test(value)) return;
  if (field.kind === 'url' && !/^https?:\/\/\S+$/.test(value)) return;
  if (field.kind === 'email' && !/^[^\s@]+@[^\s@]+$/.test(value)) return;
  if (field.kind === 'tel' && !/\d/.test(value)) return;
  if (field.kind === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
  return { value };
}

export function customFor(profile: Profile, label: string): CustomFact | undefined {
  const key = questionKey(label);
  if (!key) return;
  const found = profile.custom?.filter(fact => questionKey(fact.label) === key) ?? [];
  return found.length === 1 ? found[0] : undefined;
}
