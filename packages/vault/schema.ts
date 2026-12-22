import { detailKeys, validDetail, validResults } from '../profiles/details';
import { secureOrigin } from '../contracts/target';
import type { Profile } from '../contracts';
import { modules, protectedText, safeLabel } from '../profiles/setup';

export type Vault = { schemaVersion: 1; profiles: Profile[] };

export function uuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
}

export function record(value: unknown, allowed: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).every(key => allowed.includes(key));
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
}

function profile(value: unknown): value is Profile {
  if (!record(value, ['id', 'title', 'fullName', 'phone', 'collegeEmail', 'personalEmail', 'results',
    'custom', 'modules', 'bindings', 'details', 'sites', 'degrees', 'jobs', 'projects', 'answers']) || !uuid(value.id) || !text(value.title, 60) || !value.title.trim()) return false;
  if ('fullName' in value && !text(value.fullName, 160)) return false;
  if ('phone' in value && !text(value.phone, 32)) return false;
  for (const key of ['personalEmail', 'collegeEmail']) {
    const email = value[key];
    if (key in value && (!text(email, 254) || (email && !/^[^\s@]+@[^\s@]+$/.test(email)))) return false;
  }
  if ('modules' in value && (!record(value.modules, Object.keys(modules)) ||
      !Object.values(value.modules).every(v => text(v, 256)))) return false;
  if ('custom' in value) {
    if (!Array.isArray(value.custom) || value.custom.length > 20) return false;
    const ids = new Set<string>();
    const labels = new Set<string>();
    for (const item of value.custom) {
      if (!record(item, ['id', 'label', 'value']) || !uuid(item.id) || ids.has(item.id) ||
          !text(item.label, 80) || !safeLabel(item.label) || !text(item.value, 1024) || !item.value.trim()) return false;
      const label = item.label.normalize('NFKC').trim().toLowerCase();
      if (labels.has(label)) return false;
      ids.add(item.id);
      labels.add(label);
    }
  }
  if ('bindings' in value) {
    if (!Array.isArray(value.bindings) || value.bindings.length > 200 || !Array.isArray(value.custom)) return false;
    const keys = new Set<string>();
    for (const binding of value.bindings) {
      if (!record(binding, ['origin', 'adapter', 'fingerprint', 'customId', 'created']) ||
          binding.adapter !== 1 || !text(binding.origin, 512) || secureOrigin(binding.origin) !== binding.origin ||
          !text(binding.fingerprint, 64) || !/^[a-f0-9]{64}$/.test(binding.fingerprint) ||
          !uuid(binding.customId) || !value.custom.some(item => item.id === binding.customId) ||
          !text(binding.created, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(binding.created)) return false;
      const key = binding.origin + ':' + binding.fingerprint;
      if (keys.has(key)) return false;
      keys.add(key);
    }
  }
  if ('degrees' in value && !entries(value.degrees, { institution: 256, degree: 256, branch: 256, gradYear: 4 }, 10,
      item => validDetail('gradYear', item.gradYear!))) return false;
  if ('jobs' in value && !entries(value.jobs, { employer: 256, title: 256 }, 10, () => true)) return false;
  if ('projects' in value && !entries(value.projects, { title: 256, link: 256, summary: 5000 }, 20, item => link(item.link!))) return false;
  if ('answers' in value && !entries(value.answers, { question: 160, text: 5000 }, 30,
      item => !!item.question!.trim() && !!item.text!.trim() && !protectedText(item.question!))) return false;
  if ('sites' in value && (!Array.isArray(value.sites) || value.sites.length > 200 || new Set(value.sites).size !== value.sites.length ||
      !value.sites.every(site => text(site, 512) && secureOrigin(site) === site))) return false;
  if (!Array.isArray(value.results) || value.results.length > 100) return false;
  if ('details' in value) {
    const d = value.details;
    if (!record(d, detailKeys) || detailKeys.some(k => k in d && (!text(d[k], 256) || !validDetail(k, d[k])))) return false;
  }
  return value.results.every(r => record(r, ['semester', 'metric', 'scale', 'value']) &&
    text(r.value, 12)) && validResults(value.results);
}

// Lists of entries with a fixed set of text parts. At least one part has text.
function entries(value: unknown, limits: Record<string, number>, most: number, check: (item: Record<string, string>) => boolean) {
  if (!Array.isArray(value) || value.length > most) return false;
  const keys = Object.keys(limits);
  return new Set(value.map(item => item?.id)).size === value.length && value.every(item =>
    record(item, ['id', ...keys]) && uuid(item.id) && keys.every(key => {
      const part = item[key];
      // Only long text may span lines.
      return text(limits[key]! > 256 && typeof part === 'string' ? part.replaceAll('\n', ' ') : part, limits[key]!);
    }) && keys.some(key => (item[key] as string).trim()) && check(item as Record<string, string>));
}
const link = (value: string) => !value || validDetail('github', value);

export function validate(value: unknown): asserts value is Vault {
  if (!record(value, ['schemaVersion', 'profiles']) || value.schemaVersion !== 1 ||
      !Array.isArray(value.profiles) || value.profiles.length > 20 ||
      !value.profiles.every(profile) ||
      new Set(value.profiles.map(p => p.title.trim().normalize('NFKC').toLowerCase())).size !== value.profiles.length ||
      new Set(value.profiles.map(p => p.id)).size !== value.profiles.length ||
      // A site opens one profile. Two claims would make the choice a guess.
      new Set(value.profiles.flatMap(p => p.sites ?? [])).size !== value.profiles.flatMap(p => p.sites ?? []).length) throw Error('Invalid vault data');
}
