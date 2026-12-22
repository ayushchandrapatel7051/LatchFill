import type { Degree, Job, LongAnswer, Profile, Project, Slot } from '../contracts';
import { tidyLink, validDetail } from './details';
import { slotLabel, slotValue, withSlot } from './slots';

/** One line of text from a resume, with its left edge and text height in points. */
export type Line = { text: string; x: number; size: number };
type Plain<T> = Omit<T, 'id'>;
export type Found = { label: string; value: string } & (
  | { slot: Slot }
  | { list: 'degrees'; item: Plain<Degree> }
  | { list: 'jobs'; item: Plain<Job> }
  | { list: 'projects'; item: Plain<Project> }
  | { list: 'answers'; item: Plain<LongAnswer> });

type Section = 'top' | 'contact' | 'education' | 'work' | 'projects' | 'skills' | 'summary' | 'other';
const headings = ([
  ['contact', /^contact(?: (?:me|details|information|info))?$|^personal (?:details|information|info)$/],
  ['education', /^(?:education(?:al)?|academics?)(?: (?:and )?(?:background|qualifications?|details|history|profile|training))?$|^(?:academic |educational )?qualifications?$/],
  ['work', /^(?:(?:work|professional|employment|relevant|industry|career|internship|job) )?(?:experience|history)$|^(?:employment|internships?|work)$|^(?:experience|work|internships?) and (?:internships?|experience|employment)$/],
  ['projects', /^(?:(?:academic|personal|key|selected|major|side|technical|notable|relevant) )?projects?(?: (?:work|experience|undertaken))?$/],
  ['skills', /^(?:(?:technical|key|core|professional|relevant) )?(?:skills?|competenc(?:y|ies)|technologies)(?: (?:summary|set|and (?:tools|technologies|interests|abilities|expertise)))?$/],
  ['summary', /^(?:(?:professional|career|executive|personal) )?(?:summary|profile|objective|statement)$|^about(?: me)?$|^profile summary$/],
  ['other', /^(?:(?:professional |relevant )?certifications?|licen[cs]es|certificates|courses|(?:relevant )?coursework|training|achievements?|awards?|honou?rs|publications?|research|languages?|interests|hobbies|references?|referees|declaration|activities|extra ?curricular(?: activities)?|co curricular(?: activities)?|volunteer(?:ing)?(?: experience)?|leadership(?: experience)?|positions? of responsibility|strengths|patents|memberships?)(?: and [a-z ]{3,24})?$/],
  // A heading spaced out letter by letter loses the gaps between its words.
] satisfies [Section, RegExp][]).map(([name, pattern]): [Section, RegExp] => [name, new RegExp(pattern.source.replaceAll(' ', ' ?'))]);
function headingOf(text: string): Section | undefined {
  if (text.length > 60) return;
  // Some designs space a heading out, as in "E D U C A T I O N".
  const joined = /^(?:\p{L} ){3,}\p{L}$/u.test(text.trim()) ? text.replaceAll(' ', '') : text;
  const words = joined.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z]+/g, ' ').trim();
  return headings.find(([, pattern]) => pattern.test(words))?.[0];
}

const bullet = /^\s*(?:[•●○◦▪■□➢➤►▸‣⁃∙·*]|[-–—](?=\s)|\u{f0b7})\s*/u;
const email = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const moment = `(?:(?:${month}\\.?,?\\s*|\\d{1,2}[/.])?['’]?(?:19|20)?\\d{2})`;
const range = new RegExp(`\\(?\\b${moment}\\s*(?:-|–|—|to|until)\\s*(?:${moment}|present|current|now|ongoing|today|till date|date)\\b\\)?`, 'i');
const single = new RegExp(`\\(?\\b(?:expected\\s*:?\\s*|graduat(?:ed|ing|ion)\\s*:?\\s*)?(?:${month}\\.?,?\\s*)?(?:19|20)\\d{2}\\b\\)?`, 'gi');
const ongoing = /\b(?:present|current|now|ongoing|today|date)\b/i;
const grades = /[,;|(]?\s*(?:\d+(?:\.\d+)?\s*(?:\/\s*\d+)?\s*)?\b(?:c\.?g\.?p\.?a|s\.?g\.?p\.?a|g\.?p\.?a|percentage|percent|score|marks|grade)\b.*$/i;
const trim = (text: string) => text.replace(/\s+/g, ' ').replace(/^[\s,;:|•·–—-]+|[\s,;:|•·–—(-]+$/g, '').trim();
const undated = (text: string) => trim(text.replace(range, ' ').replace(single, ' ').replace(grades, ' '));
const parts = (text: string) => text.replace(range, '\t').split(/\t|\s[|•·]\s|\s[–—-]\s/).map(undated).filter(Boolean);

const degreeWords = /\b(?:b\.? ?tech|m\.? ?tech|b\.? ?e|m\.? ?e|b\.? ?sc|m\.? ?sc|b\.?s|m\.?s|b\.? ?a|m\.? ?a|b\.? ?com|m\.? ?com|bca|mca|bba|mba|b\.? ?ed|m\.? ?ed|b\.? ?arch|llb|llm|mbbs|ph\.? ?d|bachelor(?:['’]?s)?|master(?:['’]?s)?|doctor(?:ate)?|diploma|associate(?:['’]?s)? degree)(?![a-z])/i;
const schoolWords = /\b(?:university|college|institute|school|academy|polytechnic|faculty|vidyalaya|iit|nit|iiit)\b/i;
const twelfth = /\b(?:12(?:th)?|xii|hsc|higher secondary|senior secondary|intermediate|puc)\b/i;
const tenth = /\b(?:10(?:th)?|x|ssc|sslc|matriculation|secondary)\b/i;
const titleWords = /\b(?:engineer|developer|intern|manager|analyst|designer|consultant|lead|head|director|officer|associate|assistant|executive|specialist|architect|administrator|scientist|teacher|lecturer|professor|trainee|coordinator|accountant|nurse|technician|representative|supervisor|programmer|researcher|tutor|writer|editor|founder|volunteer|fellow|apprentice|clerk|cashier|recruiter|strategist|producer|owner|instructor|librarian|pharmacist|electrician|advisor|agent)\b/i;

function link(text: string) {
  return /(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|me|in|co|app|site|tech|ai|xyz|page|info|uk|us|ca|au|de|example)(?:\/[^\s|,;)]*)?(?![a-z@.])/i.exec(text.replace(email, ' '))?.[0]?.replace(/[.,;]+$/, '');
}
const secure = (url: string) => tidyLink(url.replace(/^http:/i, 'https:'));

function education(lines: Line[]): { entries: Plain<Degree>[]; school10?: string | undefined; school12?: string | undefined } {
  const entries: (Plain<Degree> & { school?: boolean })[] = [];
  let school10: string | undefined, school12: string | undefined;
  let now: (Plain<Degree> & { school?: boolean }) | undefined;
  const next = () => { entries.push(now = { institution: '', degree: '', branch: '', gradYear: '' }); return now; };
  for (const { text } of lines) {
    const plain = text.replace(bullet, '');
    if (/\b(?:relevant )?coursework\b|\bcourses\b/i.test(plain)) continue;
    const isDegree = degreeWords.test(plain) && plain.length <= 160;
    const isSchool = !isDegree && (twelfth.test(plain) || tenth.test(plain)) && plain.length <= 160;
    if (isSchool && !(now?.school && !now.degree)) {
      if (!now || now.degree || now.school) next();
      now!.school = true;
    }
    if (isDegree) {
      if (!now || now.degree || now.school) next();
      const piece = parts(plain).find(part => degreeWords.test(part)) ?? '';
      // "B.Tech in Physics", "B.E. (Physics)" and "Bachelor of Science, Physics".
      const inside = /^([^(]+?)\s*\(([^()]{2,80})\)\s*(.*)$/.exec(piece);
      if (inside && degreeWords.test(inside[1]!) && !degreeWords.test(inside[2]!)) {
        now!.degree = trim(inside[1]!);
        now!.branch = trim(inside[2]!);
        if (schoolWords.test(inside[3]!)) now!.institution = trim(inside[3]!);
      }
      const [, degree = '', branch = ''] = /^(.*?)(?:\s+in\s+|\s*[,(:]\s*)(.+)$/i.exec(piece) ?? [, piece];
      if (!now!.degree && degreeWords.test(degree)) {
        now!.degree = trim(degree);
        if (!schoolWords.test(branch)) now!.branch = trim(branch.replace(/[()]/g, ''));
        else now!.institution = trim(branch);
      }
    }
    const school = parts(plain).find(part => schoolWords.test(part) && !degreeWords.test(part) && part.length <= 120);
    if (school) {
      if (!now || (now.institution && !isDegree && !isSchool)) next();
      now!.institution ||= school;
    }
    if (!now) continue;
    const years = [...plain.matchAll(/\b(?:19|20)\d{2}\b/g)].map(match => match[0]);
    const latest = years.sort().at(-1);
    if (latest && latest > now.gradYear) now.gradYear = latest;
    const percent = /\b(\d{2}(?:\.\d{1,2})?)\s*%/.exec(plain)?.[1];
    if (percent && (now.school || isSchool)) {
      // "Senior secondary" also contains "secondary", so the higher class is read first.
      if (twelfth.test(plain)) school12 ??= percent;
      else if (tenth.test(plain)) school10 ??= percent;
    }
  }
  return { entries: entries.filter(item => !item.school && item.degree).map(({ school: _, ...item }) => item), school10, school12 };
}

function work(lines: Line[]) {
  const jobs: (Plain<Job> & { now: boolean })[] = [];
  const header = (line?: Line) => !!line && !bullet.test(line.text) && line.text.length <= 120 && !/[.;]$/.test(line.text.trim());
  lines.forEach((line, i) => {
    const dates = range.exec(line.text)?.[0];
    if (!dates || !header(line)) return;
    const own = split(line.text);
    // The other half of the heading sits on the line above or below.
    const above = lines[i - 1], below = lines[i + 1];
    const near = [header(above) && !range.test(above!.text) ? split(above!.text) : [], header(below) && !range.test(below!.text) ? split(below!.text) : []];
    const pick = (all: string[]) => {
      const title = all.find(part => titleWords.test(part));
      return title ? { title, employer: all.find(part => part !== title) ?? '' } : undefined;
    };
    const found = (own.length > 1 ? pick(own) : undefined) ?? near.map(other => other.length && pick([...own, ...other])).find(x => x && x.employer);
    if (found && found.employer && !jobs.some(job => job.employer === found.employer && job.title === found.title)) {
      jobs.push({ ...found, now: ongoing.test(dates) });
    }
  });
  return jobs;
  function split(text: string) {
    return parts(text).flatMap(part => part.split(/,\s+|\s+at\s+|\s*@\s*/)).map(trim).filter(part => part.length > 1 && part.length <= 100);
  }
}

function projects(lines: Line[]): Plain<Project>[] {
  const left = Math.min(...lines.map(line => line.x));
  const bulleted = lines.every(line => bullet.test(line.text) || line.x > left + 3) && lines.some(line => bullet.test(line.text));
  // "Smart Irrigation: Waters a garden…" starts a project even without a visible bullet.
  const named = /^(?!(?:tech|tool|stack|link|role|duration|description|language|framework|built|source|code|url|team|key)[^:]*:)\p{Lu}[^:.]{2,60}:\s+(?=\S)/iu;
  const found: Plain<Project>[] = [];
  for (const { text, x } of lines) {
    const plain = trim(text.replace(bullet, ''));
    const starts = bulleted ? bullet.test(text) : !bullet.test(text) && x <= left + 3 && (named.test(text) || (text.length <= 110 && !/[.;]$/.test(text.trim())));
    const url = link(text);
    if (starts) {
      const rest = trim(url ? plain.replace(url, ' ') : plain);
      const [, title = rest, mark = '', about = ''] = /^(.{3,80}?)(\s*:\s+|\t|\s[|–—-]\s)(.+)$/.exec(text.replace(bullet, '').replace(url ?? '\n', ' ')) ?? [];
      // After a bar or dash there is usually a date or a list of tools instead.
      found.push({ title: undated(title).slice(0, 256), link: url ? secure(url) : '', summary: bulleted || mark.includes(':') ? trim(about) : '' });
      continue;
    }
    const last = found.at(-1);
    if (!last || !plain) continue;
    if (url && !last.link) last.link = secure(url);
    // A line without its own bullet continues the one above.
    last.summary += (last.summary && (bullet.test(text) && !bulleted ? '\n' : ' ')) + plain;
  }
  return found.filter(item => item.title.length > 2 && item.title.split(' ').length <= 14)
    .map(item => ({ ...item, link: validDetail('github', item.link) ? item.link : '', summary: item.summary.slice(0, 5000) }));
}

function skills(lines: Line[]) {
  const items: string[] = [];
  for (const { text } of lines) {
    const plain = text.replace(bullet, '').replace(/^[^:,]{2,40}:\s*/, '');
    for (const item of plain.split(/[,;|•·\t]/).map(trim)) {
      if (item && item.length <= 40 && !items.some(known => known.toLowerCase() === item.toLowerCase())) items.push(item);
    }
  }
  let text = '';
  for (const item of items) if ((text + ', ' + item).length <= 256) text += (text && ', ') + item;
  return text;
}

const capitalised = (text: string) => text !== text.toUpperCase() ? text :
  text.toLowerCase().replace(/(^|[\s.'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

/**
 * Suggests profile details from the text of a resume. Layouts differ, so every
 * result is a guess for the user to check. Unclear parts are left out.
 */
export function readResume(lines: readonly Line[], urls: readonly string[] = []): Found[] {
  const groups: Record<Section, Line[]> = { top: [], contact: [], education: [], work: [], projects: [], skills: [], summary: [], other: [] };
  let section: Section = 'top';
  let references = false;
  for (const line of lines.slice(0, 1000)) {
    // Real lines are short. Cutting the rest keeps every pattern below fast.
    const text = line.text.slice(0, 300).normalize('NFKC').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
    if (!text) continue;
    const heading = headingOf(text);
    if (heading) {
      section = heading;
      references = /refer/i.test(text);
    } else if (!references) groups[section].push({ ...line, text });
  }
  const found: Found[] = [];
  const add = (slot: Slot, value: string | undefined) => {
    if (value && withSlot({ id: '', title: '', results: [] }, slot, value)) found.push({ slot, label: slotLabel(slot), value });
  };
  const top = groups.top.slice(0, 14);
  const contact = [...top, ...groups.contact];

  // A name set in large type may take two lines.
  const first = top.slice(0, 6);
  const largest = Math.max(...first.map(line => line.size));
  const big = first.filter(line => line.size > largest - 0.5);
  const names = [...big.length > 1 && big.length < 4 ? [{ ...big[0]!, text: big.map(line => line.text).join(' ') }] : [], ...first].filter(({ text }) => /^\p{Lu}[\p{L}.'’-]*(?: (?:(?:de|da|di|del|la|van|von|der|den|bin|binti|al|el|dos|du|y) )*\p{Lu}[\p{L}.'’-]*){1,4}$/u.test(text) &&
    !/\b(?:resume|curriculum|vitae|cv|page|student|graduate|portfolio)\b/i.test(text) && !titleWords.test(text));
  const name = names.sort((a, b) => b.size - a.size)[0];
  add('fullName', name && capitalised(name.text));

  const mails = [...contact.flatMap(({ text }) => text.match(email) ?? []), ...urls.flatMap(url => /^mailto:([^?]+)/i.exec(url)?.[1] ?? [])];
  const academic = (mail: string) => /\.(?:edu|ac)(?:\.[a-z]{2})?$/i.test(mail);
  add('personalEmail', mails.find(mail => !academic(mail)));
  add('collegeEmail', mails.find(academic));
  const phone = contact.flatMap(({ text }) => text.match(/(?:\+|\b|\()\d[\d\s().-]{7,20}\d\b/g) ?? [])
    .find(number => { const digits = number.replace(/\D/g, '').length; return digits >= 10 && digits <= 15 && !range.test(number); });
  add('phone', phone && trim(phone.replace(/\s+/g, ' ')).replace(/^(\d{1,4}\))/, '($1'));

  const everywhere = [...contact.map(({ text }) => text), ...urls];
  const profileLink = (host: RegExp) => everywhere.map(text => host.exec(text)?.[0]).find(Boolean);
  const linkedin = profileLink(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\w%-]+/i);
  add('linkedin', linkedin && secure(linkedin));
  const github = profileLink(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+(?=\/?(?:[\s|,;)]|$))/i);
  add('github', github && secure(github));
  const site = contact.map(({ text }) => link(text.replace(/\S*(?:linkedin|github)\.com\S*/gi, ' '))).find(Boolean);
  add('section:Social', site && secure(site));

  for (const { text } of contact.filter(line => line.text !== name?.text)) {
    const place = text.split(/\t|\s*[|•·]\s*/).map(trim).find(part => /^\p{L}[\p{L} .'-]{1,30}(?:, \p{L}[\p{L} .'-]{1,30}){1,2}$/u.test(part) && !titleWords.test(part) && !degreeWords.test(part));
    if (!place) continue;
    const [city, state, country] = place.split(', ');
    add('section:Address', city);
    if (country) { add('state', state); add('country', country); }
    break;
  }

  const { entries, school10, school12 } = education(groups.education);
  const [main, ...others] = entries;
  if (main) {
    add('section:Education', main.institution);
    add('degree', main.degree);
    add('branch', main.branch);
    add('gradYear', main.gradYear);
  }
  add('school10', school10);
  add('school12', school12);
  for (const item of others.slice(0, 5)) {
    found.push({ list: 'degrees', item, label: 'Other degree', value: [item.degree, item.branch, item.institution, item.gradYear].filter(Boolean).join(' · ') });
  }

  const jobs = work(groups.work).slice(0, 8);
  const current = jobs.find(job => job.now);
  if (current) {
    add('section:Employment', current.employer);
    add('workTitle', current.title);
  }
  for (const { employer, title } of jobs.filter(job => job !== current)) {
    found.push({ list: 'jobs', item: { employer, title }, label: 'Earlier job', value: title + ' · ' + employer });
  }
  add('section:Skills', skills(groups.skills));
  for (const item of groups.projects.length ? projects(groups.projects).slice(0, 8) : []) {
    found.push({ list: 'projects', item, label: 'Project', value: [item.title, item.link, item.summary].filter(Boolean).join('\n') });
  }
  const summary = groups.summary.map(({ text }) => trim(text.replace(bullet, ''))).join(' ').slice(0, 5000);
  if (summary.length >= 40) {
    found.push({ list: 'answers', item: { question: 'Tell us about yourself', text: summary }, label: 'Long answer · Tell us about yourself', value: summary });
  }
  return found;
}

const most = { degrees: 10, jobs: 10, projects: 20, answers: 30 } as const;
const same = (a: object, b: object) => Object.entries(b).every(([key, value]) => (a as Record<string, unknown>)[key] === value);

/** What a suggestion would replace, or nothing when it adds to the profile. `known` means it is already saved. */
export function compare(profile: Profile, found: Found): { known: boolean; replaces: string } {
  if ('slot' in found) {
    const saved = slotValue(profile, found.slot);
    return { known: saved === found.value, replaces: saved };
  }
  const list = profile[found.list] ?? [];
  const old = found.list === 'answers' ? profile.answers?.find(item => item.question === found.item.question)?.text ?? '' : '';
  return { known: list.some(item => same(item, found.item)), replaces: old };
}

/** The profile with the chosen suggestions added. Nothing is saved here. */
export function withFound(profile: Profile, chosen: readonly Found[]): Profile {
  let next = profile;
  for (const found of chosen) {
    if ('slot' in found) { next = withSlot(next, found.slot, found.value) ?? next; continue; }
    if (compare(next, found).known) continue;
    let list: readonly { id: string }[] = next[found.list] ?? [];
    if (found.list === 'answers') list = (next.answers ?? []).filter(item => item.question !== found.item.question);
    if (list.length < most[found.list]) next = { ...next, [found.list]: [...list, { ...found.item, id: crypto.randomUUID() }] };
  }
  return next;
}
