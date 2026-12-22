import { Heading } from './Heading';
import { details, detailKeys, links, tidyLink, validDetail, validResults } from '../../../packages/profiles/details';
import { useState } from 'react';
import type { CustomFact, Degree, Job, LongAnswer, ModuleKey, Profile, Project } from '../../../packages/contracts';
import { Entries, tidyEntries } from './Entries';
import { Import } from './Import';
import { modules, protectedText, roleList, safeLabel, sections, type Role } from '../../../packages/profiles/setup';
import { Icon } from './Icon';
import { samplesEnabled } from '../samples';

function toggle<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter(x => x !== item) : [...items, item];
}

export function Setup({ origin, useOnce, useSamples, cancel, initial, saving, busy, onboarding }: {
  origin: string;
  initial?: Profile | undefined;
  saving?: boolean;
  onboarding?: boolean;
  busy?: boolean;
  useOnce: (profile: Profile) => void;
  /** Local sample builds only: skip typing and start with the fictional sample profiles. */
  useSamples?: (() => void) | undefined;
  cancel: () => void;
}) {
  const [roles, choose] = useState<Role[]>([]);
  const [extra, add] = useState<ModuleKey[]>([...new Set<ModuleKey>([
    ...Object.keys(initial?.modules ?? {}) as ModuleKey[],
    ...detailKeys.filter(k => initial?.details?.[k]).map(k => details[k][0]).filter(key => key !== 'Basic'),
    ...(initial?.results.length || initial?.degrees?.length ? ['Education' as const] : []),
    ...(initial?.jobs?.length ? ['Employment' as const] : []),
    ...(initial?.projects?.length ? ['Projects' as const] : []),
  ])]);
  const [basic, setBasic] = useState({ title: initial?.title ?? 'Personal', fullName: initial?.fullName ?? '',
    personalEmail: initial?.personalEmail ?? '', phone: initial?.phone ?? '' });
  const typed = (key: keyof typeof basic) => ({ value: basic[key], onChange: (e: { target: { value: string } }) => setBasic({ ...basic, [key]: e.target.value }) });
  const [imported, noteImport] = useState(false);
  const [answers, update] = useState<Partial<Record<ModuleKey, string>>>(initial?.modules ?? {});
  const [custom, edit] = useState<CustomFact[]>([...initial?.custom ?? []]);
  const [facts, detail] = useState(initial?.details ?? {});
  const [degrees, setDegrees] = useState<Degree[]>([...initial?.degrees ?? []]);
  const [jobs, setJobs] = useState<Job[]>([...initial?.jobs ?? []]);
  const [projects, setProjects] = useState<Project[]>([...initial?.projects ?? []]);
  const [long, setLong] = useState<LongAnswer[]>([...initial?.answers ?? []]);
  const [results, grade] = useState([...initial?.results ?? []]);
  function changeResult(index: number, patch: Partial<Profile['results'][number]>) {
    grade(results.map((r, i) => i === index ? { ...r, ...patch } : r));
  }
  const [error, warn] = useState('');
  // College email is asked only of students, teachers and professors. A saved or
  // typed address stays visible, so editing a profile never drops it unseen.
  const [college, setCollege] = useState(initial?.collegeEmail ?? '');
  const askCollege = roles.includes('Student') || roles.includes('Teacher or professor') ||
    !!initial?.collegeEmail || !!college;
  const suggested = sections(roles, extra);
  const keys = Object.keys(modules) as ModuleKey[];
  function change(id: string, patch: Partial<CustomFact>) {
    edit(custom.map(item => item.id === id ? { ...item, ...patch } : item));
  }

  // Imported details land in the same fields the user can edit. Saving stays separate.
  const draft = (): Profile => ({ id: initial?.id ?? '', ...basic, collegeEmail: college, results, details: facts, custom,
    modules: answers, degrees, jobs, projects, answers: long });
  function fill(next: Profile) {
    setBasic({ title: basic.title, fullName: next.fullName ?? '', personalEmail: next.personalEmail ?? '', phone: next.phone ?? '' });
    setCollege(next.collegeEmail ?? '');
    detail(next.details ?? {});
    update(next.modules ?? {});
    setDegrees([...next.degrees ?? []]);
    setJobs([...next.jobs ?? []]);
    setProjects([...next.projects ?? []]);
    setLong([...next.answers ?? []]);
    add([...new Set<ModuleKey>([...extra, ...keys.filter(key => next.modules?.[key]),
      ...detailKeys.filter(k => next.details?.[k]).map(k => details[k][0]).filter(key => key !== 'Basic'),
      ...(next.degrees?.length ? ['Education' as const] : []), ...(next.jobs?.length ? ['Employment' as const] : []),
      ...(next.projects?.length ? ['Projects' as const] : [])])]);
    noteImport(true);
  }

  const count = (key: ModuleKey) => [answers[key], ...detailKeys.filter(k => details[k][0] === key).map(k => facts[k]),
    ...(key === 'Education' ? [...results.map(r => r.value), ...tidyEntries(degrees)] : key === 'Employment' ? tidyEntries(jobs) :
      key === 'Projects' ? tidyEntries(projects) : [])].filter(Boolean).length;
  return <section className="screen setup" onKeyDown={e => {
    if (e.key === 'Escape' && !busy) cancel();
  }}>
    {onboarding && <ol className="steps" aria-label="Setup steps">
      <li aria-current="step"><b>1</b>Profile details</li><li><b>2</b>Encrypt</li><li><b>3</b>Use the toolbar</li>
    </ol>}
    <Heading>{saving ? 'Profile details' : onboarding ? 'Set up your profile' : 'Quick setup'}</Heading>
    {onboarding && <p className="lede">Your saved profiles are encrypted on this device. When you fill a form, the website can read your answers immediately, even before you submit.</p>}
    {origin && <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>}
    <p className="callout"><Icon name="info" /><span>Add only details you want to reuse. Never save passwords, card numbers or government IDs. {origin ? 'This popup closes when you click outside it.' : 'Save locally with a passphrase. You can edit your details later.'}</span></p>
    {!origin && <Import profile={draft} use={fill} />}
    <form className="stack-form" autoComplete="off" onSubmit={event => {
      event.preventDefault();
      const labels = custom.map(item => item.label.trim().normalize('NFKC').toLowerCase());
      if (custom.some(item => !item.value.trim() || !safeLabel(item.label)) ||
          new Set(labels).size !== labels.length) {
        warn('Use distinct, non-sensitive labels and fill each custom answer or remove it.');
        return;
      }
      const saved = { ...facts };
      for (const key of links) if (saved[key]) saved[key] = tidyLink(saved[key]);
      if (!validResults(results) || detailKeys.some(key => !validDetail(key, saved[key] ?? ''))) {
        warn('Check years, percentages, links, contact formats and unique semester results against their scales.');
        return;
      }
      const more = {
        degrees: tidyEntries(degrees), jobs: tidyEntries(jobs),
        projects: tidyEntries(projects).map(item => ({ ...item, link: tidyLink(item.link) })), answers: tidyEntries(long),
      };
      if (more.degrees.some(item => !validDetail('gradYear', item.gradYear)) || more.projects.some(item => item.link && !validDetail('github', item.link))) {
        warn('Check the graduation year of each degree and the link of each project.');
        return;
      }
      if (more.answers.some(item => !item.question || !item.text || protectedText(item.question))) {
        warn('Give each long answer a question and some text. Leave out passwords, payment and other sensitive questions.');
        return;
      }
      const { degrees: _d, jobs: _j, projects: _p, answers: _a, ...before } = initial ?? {};
      useOnce({
        ...before, ...Object.fromEntries(Object.entries(more).filter(([, items]) => items.length)), id: initial?.id ?? crypto.randomUUID(), title: basic.title.trim() || 'Personal', fullName: basic.fullName.trim(),
        phone: basic.phone.trim(), personalEmail: basic.personalEmail.trim(), collegeEmail: college.trim(),
        results, details: saved, custom, modules: answers.Social ? { ...answers, Social: tidyLink(answers.Social) } : answers,
        bindings: (initial?.bindings ?? []).filter(b => custom.some(c => c.id === b.customId)),
      });
    }}>
      <fieldset className="card">
        <legend>Suggest sections by role <span className="optional">(optional)</span></legend>
        <div className="chips">{roleList.map(role => <label key={role} className="chip">
          <input type="checkbox" checked={roles.includes(role)} onChange={() => choose(toggle(roles, role))} />
          {role}
        </label>)}</div>
      </fieldset>
      <fieldset className="card">
        <legend>Basic details</legend>
        <div className="grid-2">
          <label className="field"><span>Profile nickname</span><input name="title" maxLength={60} {...typed('title')} /></label>
          <label className="field"><span>Full name</span><input name="fullName" {...typed('fullName')} maxLength={160} /></label>
          {(['givenName', 'middleName', 'familyName', 'middleInitial'] as const).map(key => <label key={key} className="field">
            <span>{details[key][1]}</span><input maxLength={160} value={facts[key] ?? ''}
              onChange={e => detail({ ...facts, [key]: e.target.value })} /></label>)}
          <label className="field"><span>Date of birth</span><input type="date" value={facts.birthDate ?? ''}
            onChange={e => detail({ ...facts, birthDate: e.target.value })} /></label>
          <label className="field"><span>Personal email</span><input name="personalEmail" {...typed('personalEmail')} type="email" maxLength={254} /></label>
          {askCollege && <label className="field"><span>College email</span><input name="collegeEmail" value={college}
            onChange={e => setCollege(e.target.value)} type="email" maxLength={254} /></label>}
          <label className="field"><span>Phone</span><input name="phone" {...typed('phone')} type="tel" maxLength={32} /></label>
        </div>
      </fieldset>
      <details className="card section" open={roles.includes('Custom profile')}>
        <summary>All sections</summary>
        <div className="chips">{keys.map(key => <label key={key} className="chip">
          <input type="checkbox" checked={extra.includes(key)} onChange={() => add(toggle(extra, key))} />
          {key}
        </label>)}</div>
      </details>
      {suggested.map(key => <details key={key} className="card section module" open={(!!initial || imported) && extra.includes(key)}>
        <summary><span>{key}</span><span className="section-count" aria-hidden="true">{count(key) ? count(key) + ' filled' : 'Empty'}</span></summary>
        <div className="grid-2">
          <label className="field"><span>{modules[key]}</span><input maxLength={256} value={answers[key] ?? ''}
            onChange={event => update({ ...answers, [key]: event.target.value })} /></label>
          {detailKeys.filter(k => details[k][0] === key).map(k => <label key={k} className="field">
            <span>{details[k][1]}</span><input maxLength={256} value={facts[k] ?? ''}
              onChange={e => detail({ ...facts, [k]: e.target.value })} />
          </label>)}
        </div>
        {key === 'Education' && <>
          <p className="muted">Enter results for one program. Preserve the original scale.</p>
          {results.map((result, i) => <fieldset key={i} className="result-row">
            <legend>Result {i + 1}</legend>
            <label className="field"><span>Semester</span><input type="number" min={1} max={99} value={result.semester || ''}
              onChange={e => changeResult(i, { semester: Number(e.target.value) })} /></label>
            <label className="field"><span>Metric</span><select value={result.metric} onChange={e =>
              changeResult(i, { metric: e.target.value === 'CGPA' ? 'CGPA' : 'SGPA' })}>
              <option>CGPA</option><option>SGPA</option>
            </select></label>
            <label className="field"><span>Scale</span><select value={result.scale} onChange={e => changeResult(i, { scale: Number(e.target.value) })}>
              <option>10</option><option>4</option>
            </select></label>
            <label className="field"><span>Grade</span><input inputMode="decimal" value={result.value} maxLength={12}
              onChange={e => changeResult(i, { value: e.target.value })} /></label>
            <button type="button" className="btn text small danger" onClick={() => grade(results.filter((_, n) => n !== i))}>Remove result</button>
          </fieldset>)}
          <button type="button" className="btn outlined small" disabled={results.length >= 100} onClick={() =>
            grade([...results, { semester: 0, metric: 'CGPA', value: '', scale: 10 }])}><Icon name="plus" />Add result</button>
          <Entries title="Other degrees" note="Your main degree is above. A form that asks for a degree offers all of them, unticked."
            items={degrees} update={setDegrees} most={10} add="Add degree" columns={[
              { key: 'degree', label: 'Other degree', max: 256 }, { key: 'institution', label: 'Other institution', max: 256 },
              { key: 'branch', label: 'Other branch', max: 256 }, { key: 'gradYear', label: 'Other graduation year', max: 4 }]} />
        </>}
        {key === 'Employment' && <Entries title="Earlier jobs" note="Your current job is above. These also answer questions such as “Previous employer”."
          items={jobs} update={setJobs} most={10} add="Add job" columns={[
            { key: 'employer', label: 'Earlier employer', max: 256 }, { key: 'title', label: 'Earlier job title', max: 256 }]} />}
        {key === 'Projects' && <Entries title="More projects" items={projects} update={setProjects} most={20} add="Add project" columns={[
          { key: 'title', label: 'Title', max: 256 }, { key: 'link', label: 'Link', max: 256, placeholder: 'https://' },
          { key: 'summary', label: 'Description', max: 5000, long: true }]} />}
      </details>)}
      <fieldset className="card">
        <legend>Custom details</legend>
        <p className="muted">For questions a form asks in the same words, such as “Notice period” or “Willing to relocate”. LatchFill offers them unticked.</p>
        {custom.map(item => <div key={item.id} className="grid-2 custom-row">
          <label className="field"><span>Custom label</span><input maxLength={80} value={item.label}
            onChange={e => change(item.id, { label: e.target.value })} /></label>
          <label className="field"><span>Custom answer</span><input maxLength={1024} value={item.value}
            onChange={e => change(item.id, { value: e.target.value })} /></label>
          <button type="button" className="btn text small danger" onClick={() => edit(custom.filter(x => x.id !== item.id))}>Remove</button>
        </div>)}
        <button type="button" className="btn outlined" disabled={custom.length >= 20}
          onClick={() => edit([...custom, { id: crypto.randomUUID(), label: '', value: '' }])}><Icon name="plus" />Add custom detail</button>
      </fieldset>
      <fieldset className="card">
        <legend>Long answers</legend>
        <Entries title="Open questions" note="Save answers to questions such as “Tell us about yourself”. LatchFill offers them unticked, so you can read each one before filling."
          items={long} update={setLong} most={30} add="Add long answer" columns={[
            { key: 'question', label: 'Question', max: 160 }, { key: 'text', label: 'Long answer', max: 5000, long: true }]} />
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={busy}>{saving ? 'Save profile' : onboarding ? 'Continue to encryption' : 'Use once'}</button>
        {samplesEnabled && useSamples && <button type="button" className="btn outlined" disabled={busy} onClick={() => useSamples()}>Use sample profiles</button>}
        <button type="button" className="btn text" disabled={busy} onClick={cancel}>{onboarding ? 'Skip for now' : 'Discard setup'}</button>
      </div>
    </form>
  </section>;
}
