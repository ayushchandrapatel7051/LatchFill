// Date of birth questions. A typed date is only offered when the field states
// its format: day and month order is never guessed.
export type Part = 'day' | 'month' | 'year';
type Unit = 'd' | 'm' | 'y';
export type DateFormat = { order: Unit[]; separator: string; width: Record<Unit, number> };

const months = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'];
const monthWords = new Map<string, number>();
months.forEach((name, i) => {
  monthWords.set(name, i + 1);
  monthWords.set(name.slice(0, 3), i + 1);
});
monthWords.set('sept', 9);

const dob = '(?:date of birth|dob|d\\.o\\.b|birth ?date|birthday)';
const fullDate = new RegExp(`^${dob}$`);
const partWords: Record<string, Part> = { day: 'day', dd: 'day', month: 'month', mm: 'month', year: 'year', yyyy: 'year', yy: 'year' };

export const birthSection = (section: string) => fullDate.test(splitFormat(section)[0]);

/** "date of birth (dd/mm/yyyy)" → ["date of birth", "dd/mm/yyyy"] */
export function splitFormat(label: string): [string, string | undefined] {
  const found = /^(.*?) ?\(([dmy]{1,4}[/.\- ][dmy]{1,4}[/.\- ][dmy]{1,4})\)$/.exec(label);
  return found ? [found[1]!, found[2]] : [label, undefined];
}

export function parseFormat(text: string): DateFormat | undefined {
  const found = /^([dmy]{1,4})([/.\- ])([dmy]{1,4})\2([dmy]{1,4})$/.exec(text);
  if (!found) return;
  const pieces = [found[1]!, found[3]!, found[4]!];
  const order = pieces.map(p => p[0] as Unit);
  if (new Set(order).size !== 3 || pieces.some(p => p !== p[0]!.repeat(p.length))) return;
  const width = Object.fromEntries(pieces.map(p => [p[0], p.length])) as Record<Unit, number>;
  if (width.d > 2 || width.m > 2 || (width.y !== 2 && width.y !== 4)) return;
  return { order, separator: found[2]!, width };
}

export function formatDate(iso: string, format: DateFormat) {
  const [y, m, d] = iso.split('-') as [string, string, string];
  const text: Record<Unit, string> = {
    y: format.width.y === 2 ? y.slice(2) : y,
    m: format.width.m === 2 ? m : String(Number(m)),
    d: format.width.d === 2 ? d : String(Number(d)),
  };
  return format.order.map(unit => text[unit]).join(format.separator);
}

/** Which part of a date of birth a normalized label asks for, if any. */
export function birthPart(label: string, section: string, token: string): Part | 'date' | undefined {
  const [question] = splitFormat(label);
  if (fullDate.test(question)) return 'date';
  const explicit = new RegExp(`^(?:${dob}|birth) (day|month|year)$`).exec(question) ??
    /^(day|month|year) of birth$/.exec(question);
  if (explicit) return explicit[1] as Part;
  const part = partWords[question];
  if (part && (birthSection(section) || token === 'bday-' + part)) return part;
}

/** The number an option such as "7th", "03 - March", "MAR" or "1998" stands for. */
export function optionNumber(text: string, part: Part): number | undefined {
  const tokens = text.toLowerCase().replace(/[().,/\-–—]/g, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length || tokens.length > 3) return;
  let value: number | undefined;
  for (const token of tokens) {
    const n = part === 'year' ? (/^\d{4}$/.test(token) ? Number(token) : undefined) :
      part === 'day' ? (/^\d{1,2}(?:st|nd|rd|th)?$/.test(token) ? parseInt(token, 10) : undefined) :
      /^\d{1,2}$/.test(token) ? Number(token) : monthWords.get(token);
    if (n === undefined || (value !== undefined && value !== n)) return;
    value = n;
  }
  if (value === undefined) return;
  if (part === 'day' ? value < 1 || value > 31 : part === 'month' ? value < 1 || value > 12 : value < 1900 || value > 2100) return;
  return value;
}

/** Infer the part from a complete option list: 28 to 31 days, 12 months or only years. */
export function optionsPart(texts: string[]): Part | undefined {
  if (!texts.length) return;
  const all = (part: Part) => texts.every(t => optionNumber(t, part) !== undefined);
  if (all('year')) return 'year';
  if (texts.length === 12 && all('month')) return 'month';
  if (texts.length >= 28 && texts.length <= 31 && all('day')) return 'day';
}

export function birthNumber(iso: string, part: Part) {
  return Number(part === 'year' ? iso.slice(0, 4) : part === 'month' ? iso.slice(5, 7) : iso.slice(8));
}

/** A typed day, month or year: "DD", "MM", "YYYY", "YY", "D" or "M", or no hint. */
export function formatPart(iso: string, part: Part, hint: string) {
  const n = birthNumber(iso, part);
  if (!hint) return part === 'year' ? String(n) : String(n).padStart(2, '0');
  if (part === 'year' && (hint === 'yyyy' || hint === 'yy')) return hint === 'yy' ? String(n).slice(2) : String(n);
  if (part !== 'year' && hint === part[0]!.repeat(2)) return String(n).padStart(2, '0');
  if (part !== 'year' && hint === part[0]) return String(n);
}
