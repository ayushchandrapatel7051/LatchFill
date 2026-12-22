// Common wordings for school marks, grade points and degrees. Each returns
// nothing for a question it does not fully recognise.

const percent = /^(?:(?:board|exam|marks|score|aggregate|final|in|\(?%\)?|percentage|percent) ?)+$/;
const levels = [
  [10, /^(?:(?:class|std|standard|grade) ?(?:10|10th|x)|10(?:th)?(?: (?:class|std|standard|grade))?|tenth|ssc|sslc|matric(?:ulation)?)(?= )/],
  [12, /^(?:(?:class|std|standard|grade) ?(?:12|12th|xii)|12(?:th)?(?: (?:class|std|standard|grade))?|twelfth|xii|hsc|puc|intermediate|higher secondary)(?= )/],
] as const;

/** Class 10 or class 12, when the label asks for its percentage. */
export function schoolLevel(label: string): 10 | 12 | undefined {
  for (const [level, words] of levels) {
    const start = words.exec(label)?.[0];
    if (!start) continue;
    const rest = label.slice(start.length + 1);
    if (percent.test(rest) && /%|percent/.test(rest)) return level;
  }
}

/** The stated scale, 0 when the label asks for a grade point average without one, or undefined. */
export function gradePointScale(label: string): number | undefined {
  const match = /^(?:(?:current|overall|cumulative|aggregate|latest|present|degree|graduation|ug|college) )*c?gpa(?: \(?(?:out of|on a scale of|on|\/) ?(4|10)(?:\.0)?\)?| ?\/ ?(4|10)(?:\.0)?| till date| so far)?$/.exec(label);
  return match ? Number(match[1] ?? match[2] ?? 0) : undefined;
}

const longForms: [RegExp, string][] = [
  [/bachelorofengineering/, 'be'], [/bacheloroftechnology/, 'btech'], [/bachelorofscience/, 'bsc'], [/bachelorofcommerce/, 'bcom'],
  [/bachelorofarts/, 'ba'], [/bachelorofcomputerapplications?/, 'bca'], [/bachelorofbusinessadministration/, 'bba'],
  [/masteroftechnology/, 'mtech'], [/masterofengineering/, 'me'], [/masterofscience/, 'msc'], [/masterofcommerce/, 'mcom'],
  [/masterofarts/, 'ma'], [/masterofcomputerapplications?/, 'mca'], [/masterofbusinessadministration/, 'mba'], [/doctorofphilosophy/, 'phd'],
];
const compact = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
function degreeName(text: string) {
  let name = compact(text);
  for (const [long, short] of longForms) name = name.replace(long, short);
  return name.replace(/^([a-z]+?)\1$/, '$1'); // "Bachelor of Technology (B.Tech)"
}
function degreeLevel(text: string) {
  const name = degreeName(text);
  if (/^(?:be|btech|bsc|bs|bcom|ba|bca|bba|bed|bdes|barch|bachelors?|bachelors?degree|bpharm)$/.test(name)) return 'bachelor';
  if (/^(?:me|mtech|msc|ms|mcom|ma|mca|mba|med|mdes|masters?|mastersdegree|masterdegree|mpharm)$/.test(name)) return 'master';
  if (/^(?:phd|doctorate|doctoral|doctoraldegree|doctoratedegree)$/.test(name)) return 'doctor';
}

/** One option for the saved degree: the same degree, or else its only matching level. */
export function degreeOption(choices: { id: string; text: string }[], saved: string) {
  const same = choices.filter(choice => degreeName(choice.text) === degreeName(saved));
  if (same.length) return same.length === 1 ? same[0] : undefined;
  const level = degreeLevel(saved);
  const matches = level ? choices.filter(choice => degreeLevel(choice.text) === level) : [];
  // Other named degrees at this level are different answers, not spellings of this one.
  return matches.length === 1 && matches[0] && /^(?:bachelor|master|doctor)/.test(compact(matches[0].text)) &&
    degreeLevel(matches[0].text) === level && !/of/.test(compact(matches[0].text)) ? matches[0] : undefined;
}
