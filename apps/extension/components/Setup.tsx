import { Heading } from './Heading';
import { details, detailKeys, validDetail, validResults } from '../../../packages/profiles/details';
import { useState } from 'react';
import type { CustomFact, ModuleKey, Profile } from '../../../packages/contracts';
import { modules, roleList, safeLabel, sections, type Role } from '../../../packages/profiles/setup';

function toggle<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter(x => x !== item) : [...items, item];
}

export function Setup({ origin, useOnce, cancel, initial, saving, busy, onboarding }: {
  origin: string;
  initial?: Profile | undefined;
  saving?: boolean;
  onboarding?: boolean;
  busy?: boolean;
  useOnce: (profile: Profile) => void;
  cancel: () => void;
}) {
  const [roles, choose] = useState<Role[]>([]);
  const [extra, add] = useState<ModuleKey[]>([...new Set<ModuleKey>([
    ...Object.keys(initial?.modules ?? {}) as ModuleKey[],
    ...detailKeys.filter(k => initial?.details?.[k]).map(k => details[k][0]),
    ...((initial?.results.length ?? 0) > 0 ? ['Education' as const] : []),
  ])]);
  const [answers, update] = useState<Partial<Record<ModuleKey, string>>>(initial?.modules ?? {});
  const [custom, edit] = useState<CustomFact[]>([...initial?.custom ?? []]);
  const [facts, detail] = useState(initial?.details ?? {});
  const [results, grade] = useState([...initial?.results ?? []]);
  function changeResult(index: number, patch: Partial<Profile['results'][number]>) {
    grade(results.map((r, i) => i === index ? { ...r, ...patch } : r));
  }
  const [error, warn] = useState('');
  const suggested = sections(roles, extra);
  const keys = Object.keys(modules) as ModuleKey[];
  function change(id: string, patch: Partial<CustomFact>) {
    edit(custom.map(item => item.id === id ? { ...item, ...patch } : item));
  }
  return <main className="review" onKeyDown={e => {
    if (e.key === 'Escape' && !busy) cancel();
  }}>
    <strong>LatchFill</strong>
    <Heading>{saving ? 'Profile details' : onboarding ? 'Set up your profile' : 'Quick setup'}</Heading>
    {origin && <p dir="ltr">{origin}</p>}
    <aside>Use fictional details for testing. {origin ? 'This popup closes when you click outside it.' : 'Save locally with a passphrase. You can edit your details later.'}</aside>
    <form autoComplete="off" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const get = (key: string) => String(data.get(key) ?? '').trim();
      const labels = custom.map(item => item.label.trim().normalize('NFKC').toLowerCase());
      if (custom.some(item => !item.value.trim() || !safeLabel(item.label)) ||
          new Set(labels).size !== labels.length) {
        warn('Use distinct, non-sensitive labels and fill each custom answer or remove it.');
        return;
      }
      if (!validResults(results) || detailKeys.some(key => !validDetail(key, facts[key] ?? ''))) {
        warn('Check years, percentages, contact formats and unique semester results against their scales.');
        return;
      }
      useOnce({
        ...initial, id: initial?.id ?? crypto.randomUUID(), title: get('title') || 'Personal', fullName: get('fullName'),
        phone: get('phone'), personalEmail: get('personalEmail'), collegeEmail: get('collegeEmail'),
        results, details: facts, custom, modules: answers,
        bindings: (initial?.bindings ?? []).filter(b => custom.some(c => c.id === b.customId)),
      });
    }}>
      <fieldset>
        <legend>Suggest sections by role (optional)</legend>
        {roleList.map(role => <label key={role}>
          <input type="checkbox" checked={roles.includes(role)} onChange={() => choose(toggle(roles, role))} />
          {role}
        </label>)}
      </fieldset>
      <fieldset>
        <legend>Basic details</legend>
        <label>Profile nickname<input name="title" maxLength={60} defaultValue={initial?.title ?? 'Personal'} /></label>
        <label>Full name<input name="fullName" defaultValue={initial?.fullName} maxLength={160} /></label>
        <label>Personal email<input name="personalEmail" defaultValue={initial?.personalEmail} type="email" maxLength={254} /></label>
        <label>College email<input name="collegeEmail" defaultValue={initial?.collegeEmail} type="email" maxLength={254} /></label>
        <label>Phone<input name="phone" defaultValue={initial?.phone} type="tel" maxLength={32} /></label>
      </fieldset>
      <details open={roles.includes('Custom profile')}>
        <summary>All sections</summary>
        {keys.map(key => <label key={key}>
          <input type="checkbox" checked={extra.includes(key)} onChange={() => add(toggle(extra, key))} />
          {key}
        </label>)}
      </details>
      {suggested.map(key => <details key={key} open={!!initial && extra.includes(key)}>
        <summary>{key}</summary>
        <label>{modules[key]}<input maxLength={256} value={answers[key] ?? ''}
          onChange={event => update({ ...answers, [key]: event.target.value })} /></label>
        {detailKeys.filter(k => details[k][0] === key).map(k => <label key={k}>
          {details[k][1]}<input maxLength={256} value={facts[k] ?? ''}
            onChange={e => detail({ ...facts, [k]: e.target.value })} />
        </label>)}
        {key === 'Education' && <>
          <p>Enter results for one program. Preserve the original scale.</p>
          {results.map((result, i) => <fieldset key={i}>
            <legend>Result {i + 1}</legend>
            <label>Semester<input type="number" min={1} max={99} value={result.semester || ''}
              onChange={e => changeResult(i, { semester: Number(e.target.value) })} /></label>
            <label>Metric<select value={result.metric} onChange={e =>
              changeResult(i, { metric: e.target.value === 'CGPA' ? 'CGPA' : 'SGPA' })}>
              <option>CGPA</option><option>SGPA</option>
            </select></label>
            <label>Scale<select value={result.scale} onChange={e => changeResult(i, { scale: Number(e.target.value) })}>
              <option>10</option><option>4</option>
            </select></label>
            <label>Grade<input inputMode="decimal" value={result.value} maxLength={12}
              onChange={e => changeResult(i, { value: e.target.value })} /></label>
            <button type="button" onClick={() => grade(results.filter((_, n) => n !== i))}>Remove result</button>
          </fieldset>)}
          <button type="button" disabled={results.length >= 100} onClick={() =>
            grade([...results, { semester: 0, metric: 'CGPA', value: '', scale: 10 }])}>Add result</button>
        </>}
      </details>)}
      <fieldset>
        <legend>Custom details</legend>
        <p>Use plain text only. Custom answers are never selected automatically.</p>
        {custom.map(item => <div key={item.id}>
          <label>Custom label<input maxLength={80} value={item.label}
            onChange={e => change(item.id, { label: e.target.value })} /></label>
          <label>Custom answer<input maxLength={1024} value={item.value}
            onChange={e => change(item.id, { value: e.target.value })} /></label>
          <button type="button" onClick={() => edit(custom.filter(x => x.id !== item.id))}>Remove</button>
        </div>)}
        <button type="button" disabled={custom.length >= 20}
          onClick={() => edit([...custom, { id: crypto.randomUUID(), label: '', value: '' }])}>Add custom detail</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>{saving ? 'Save profile' : onboarding ? 'Continue to encryption' : 'Use once'}</button>
      <button type="button" disabled={busy} onClick={cancel}>{onboarding ? 'Skip for now' : 'Discard setup'}</button>
    </form>
  </main>;
}
