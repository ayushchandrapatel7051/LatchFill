import { detailKeys, details } from '../../../packages/profiles/details';
import { modules } from '../../../packages/profiles/setup';
import type { ModuleKey, Profile } from '../../../packages/contracts';
import { Heading } from './Heading';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { openOn } from '../../../packages/profiles/slots';
import { revise, type Unlocked } from '../../../packages/vault/codec';
import { commit } from '../../../packages/vault/repository';
import { Setup } from './Setup';
import { backupDue, remindLater } from '../backup';
import { Shortcut } from './Shortcut';
import { Icon } from './Icon';
import { addSamples } from '../../../fixtures/samples';
import { samplesEnabled } from '../samples';

type Group = [string, [string, string | undefined][]];

function groups(profile: Profile) {
  const sections = Object.keys(modules) as ModuleKey[];
  const all: Group[] = [
    ['Contact', [['Full name', profile.fullName], ...(['givenName', 'middleName', 'familyName', 'middleInitial'] as const)
      .map((k): [string, string | undefined] => [details[k][1], profile.details?.[k]]), ['Personal email', profile.personalEmail],
      ['College email', profile.collegeEmail], ['Phone', profile.phone], ['Date of birth', profile.details?.birthDate]]],
    ...sections.map((key): Group => [key, [[modules[key], profile.modules?.[key]],
      ...detailKeys.filter(k => details[k][0] === key).map((k): [string, string | undefined] => [details[k][1], profile.details?.[k]])]]),
    ['Other degrees', (profile.degrees ?? []).map((x, i): [string, string] => [x.degree || 'Degree ' + (i + 1), [x.institution, x.branch, x.gradYear].filter(Boolean).join(' · ') || x.degree])],
    ['Earlier jobs', (profile.jobs ?? []).map((x, i): [string, string] => [x.employer || 'Job ' + (i + 1), x.title || x.employer])],
    ['More projects', (profile.projects ?? []).map((x, i): [string, string] => [x.title || 'Project ' + (i + 1), [x.summary, x.link].filter(Boolean).join('\n') || x.title])],
    ['Results', profile.results.map((r): [string, string] => [r.metric + ' · Semester ' + r.semester, r.value + ' / ' + r.scale])],
    ['Custom details', (profile.custom ?? []).map((c): [string, string] => [c.label, c.value])],
    ['Long answers', (profile.answers ?? []).map((x): [string, string] => [x.question, x.text])],
  ];
  return all.map(([title, items]): Group => [title, items.filter(([, value]) => value)]).filter(([, items]) => items.length);
}

function detailCount(filled: Group[]) {
  const total = filled.reduce((sum, [, items]) => sum + items.length, 0);
  return total === 1 ? '1 saved detail' : total + ' saved details';
}

function Facts({ filled }: { filled: Group[] }) {
  if (!filled.length) return <p className="muted">No saved details yet. Choose Edit to add them.</p>;
  return <div className="facts">{filled.map(([title, items]) => <section key={title}>
    <h3>{title}</h3>
    <dl>{items.map(([label, value], index) => <div key={index}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
  </section>)}</div>;
}

/** A copy with its own identity. Site choices and remembered fields stay with the original. */
function duplicate(profile: Profile, profiles: readonly Profile[]): Profile {
  const { bindings: _, sites: __, ...rest } = profile;
  const taken = new Set(profiles.map(p => p.title.trim().normalize('NFKC').toLowerCase()));
  let title = '';
  for (let n = 1; !title || taken.has(title.normalize('NFKC').toLowerCase()); n++) {
    const suffix = n === 1 ? ' copy' : ' copy ' + n;
    title = [...profile.title.trim()].slice(0, 60 - suffix.length).join('').trim() + suffix;
  }
  const fresh = <T extends { id: string }>(items: readonly T[] | undefined) => items?.map(item => ({ ...item, id: crypto.randomUUID() }));
  const lists = { custom: fresh(profile.custom), degrees: fresh(profile.degrees), jobs: fresh(profile.jobs),
    projects: fresh(profile.projects), answers: fresh(profile.answers) };
  return { ...rest, ...Object.fromEntries(Object.entries(lists).filter(([, items]) => items)), id: crypto.randomUUID(), title };
}

export function Profiles({ vault, origin, signal, update, choose, close, notice, backUp }: {
  vault: Unlocked;
  /** A status shown on the profile list, such as a completed restore. */
  notice?: string;
  origin: string;
  signal: AbortSignal;
  update: (next: Unlocked) => void;
  /** Starts a review with this profile, and opens it on this site next time if asked. */
  choose?: (profile: Profile, remember: boolean) => Promise<void>;
  close?: () => void;
  /** Opens the backup page, where settings offers one. */
  backUp?: () => void;
}) {
  const { profiles } = vault.data;
  const [draft, edit] = useState<Profile | 'new'>();
  const [selectedId, select] = useState<string>();
  const selected = profiles.find(p => p.id === selectedId);
  const [returnTo, setReturnTo] = useState<string>();
  const previousCard = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (selectedId && !draft) window.scrollTo(0, 0);
    if (previousCard.current) {
      previousCard.current.focus();
      setReturnTo(undefined);
    }
  }, [selectedId, draft]);
  const [deleting, remove] = useState<string>();
  const [error, warn] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, disable] = useState(false);
  const pending = useRef(false);
  const [due, setDue] = useState<'none' | 'old'>();
  useEffect(() => {
    if (!backUp) return;
    void backupDue(vault.envelope).then(state => { if (!signal.aborted) setDue(state); }, () => undefined);
  }, [vault]);
  async function attempt(action: () => Promise<void>) {
    if (pending.current || signal.aborted) return;
    pending.current = true;
    disable(true);
    warn('');
    try { await action(); }
    catch { warn('Unable to continue. Check for a duplicate nickname or a changed form or vault.'); }
    finally { pending.current = false; disable(false); }
  }
  async function save(nextProfiles: Profile[]) {
    const next = await revise(vault, { schemaVersion: 1, profiles: nextProfiles });
    await commit(vault.envelope, next.envelope, signal);
    if (signal.aborted) return;
    update(next);
    if (selectedId && !nextProfiles.some(p => p.id === selectedId)) select(undefined);
    edit(undefined);
    remove(undefined);
  }
  function sites(profile: Profile) {
    if (!profile.sites?.length) return null;
    return <div className="mappings"><h3>Opens automatically on</h3>
      {profile.sites.map(site => <div className="mapping" key={site}>
        <span><bdi>{site}</bdi></span>
        <button type="button" className="btn text small" aria-label={'Forget site ' + site}
          onClick={() => void attempt(() => save(openOn(profiles, site)))}>Forget site</button>
      </div>)}</div>;
  }
  function mappings(profile: Profile) {
    if (!profile.bindings?.length) return null;
    return <div className="mappings"><h3>Remembered fields</h3>
      {profile.bindings.map(binding => <div className="mapping" key={binding.origin + binding.fingerprint}>
        <span><bdi>{binding.origin}</bdi> · {profile.custom?.find(c => c.id === binding.customId)?.label} · {binding.created}</span>
        <button type="button" className="btn text small" onClick={() => void attempt(() => save(profiles.map(p =>
          p.id === profile.id ? { ...p, bindings: p.bindings!.filter(b => b !== binding) } : p)))}>
          Forget mapping
        </button>
      </div>)}</div>;
  }
  function actions(profile: Profile) {
    return deleting === profile.id ? <div className="confirm">
      <p>Delete this profile and its saved mappings? Backups and website entries will remain.</p>
      <div className="actions wrap">
        <button type="button" className="btn danger-fill" onClick={() => void attempt(() =>
          save(profiles.filter(item => item.id !== profile.id)))}>Confirm deletion</button>
        <button type="button" className="btn text" onClick={() => remove(undefined)}>Keep profile</button>
      </div>
    </div> : <div className="card-actions">
      {choose && <button type="button" className="btn primary" onClick={() => void attempt(() => choose(profile, remember))}>Review with this profile</button>}
      <button type="button" className={choose ? 'btn text' : 'btn primary'} onClick={() => edit(profile)}>Edit</button>
      {!choose && <button type="button" className="btn text" disabled={profiles.length >= 20} onClick={() => void attempt(async () => {
        const copy = duplicate(profile, profiles);
        await save([...profiles, copy]);
        select(copy.id);
      })}>Duplicate</button>}
      <button type="button" className="btn text danger" onClick={() => remove(profile.id)}>Delete</button>
    </div>;
  }
  function back() {
    if (busy || !selected) return;
    remove(undefined);
    setReturnTo(selected.id);
    select(undefined);
    warn('');
  }
  const lock = close && <button type="button" className="btn outlined" onClick={close}><Icon name="lock" />Lock now</button>;
  const filled = selected ? groups(selected) : [];
  return <>
    {draft ? <Setup origin={origin} initial={draft === 'new' ? undefined : draft} saving busy={busy}
      cancel={() => { edit(undefined); warn(''); }}
      useOnce={profile => void attempt(() => save(draft === 'new' ? [...profiles, profile] :
        profiles.map(item => item.id === profile.id ? profile : item)))} /> :
      selected ? <section className="screen profile-page" role="group" aria-label={selected.title}
        onKeyDown={e => { if (e.key === 'Escape' && !busy) deleting ? remove(undefined) : back(); }}>
        <div className="content-head">
          <button type="button" className="btn text back" disabled={busy} onClick={back}><Icon name="arrow" />Back to profiles</button>
          {lock}
        </div>
        <div className="content-head">
          <div>
            <Heading><bdi>{selected.title}</bdi></Heading>
            <p className="lede">{detailCount(filled)}</p>
          </div>
          <fieldset className="profile-controls" disabled={busy}>{actions(selected)}</fieldset>
        </div>
        <Facts filled={filled} />
        {!!(selected.bindings?.length || selected.sites?.length) && <fieldset className="card" disabled={busy}>{sites(selected)}{mappings(selected)}</fieldset>}
      </section> :
      <section className="screen" key="directory">
        <div className="content-head">
          <div>
            <Heading>{choose ? 'Choose a profile' : 'Saved profiles'}</Heading>
            {origin && <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>}
            <p className="lede">{choose ? 'Choosing a profile starts a fresh scan. Previous selections are discarded.' :
              <Shortcut />}</p>
            {notice && <p className="form-status" role="status">{notice}</p>}
          </div>
          <div className="head-actions">
            <button type="button" className={choose ? 'btn outlined' : 'btn primary'} disabled={busy || profiles.length >= 20} onClick={() => edit('new')}>
              <Icon name="plus" />Add profile</button>
            {samplesEnabled && !choose && <button type="button" className="btn outlined" disabled={busy || profiles.length >= 20}
              onClick={() => void attempt(async () => {
                const next = addSamples(profiles);
                if (next.length === profiles.length) warn('Every sample nickname is already in use.');
                else await save(next);
              })}><Icon name="plus" />Add sample profiles</button>}
            {lock}
          </div>
        </div>
        {due && !choose && <div className="callout reminder" role="note"><Icon name="info" />
          <span>{due === 'none' ? 'These profiles exist only in this browser. Download an encrypted backup so you can get them back.' :
            'Your last backup is over a month old and your profiles have changed since.'}</span>
          <span className="actions">
            <button type="button" className="btn tonal small" onClick={backUp}>Back up</button>
            <button type="button" className="btn text small" onClick={() => { setDue(undefined); void remindLater(vault.envelope); }}>Remind me later</button>
          </span></div>}
        {choose && profiles.length > 1 && <label className="inline-check"><input type="checkbox" className="check" checked={remember}
          onChange={e => setRemember(e.target.checked)} />Remember my choice for this site</label>}
        <div className="profile-grid">{profiles.map(profile => {
          const filled = groups(profile);
          const identity = <>
            <span className="avatar" aria-hidden="true">{[...profile.title][0]?.toUpperCase()}</span>
            <span className="profile-name"><bdi>{profile.title}</bdi><small>{detailCount(filled)}</small></span>
          </>;
          if (!choose) return <div key={profile.id} role="group" aria-label={profile.title}>
            <button type="button" className="card profile-summary" disabled={busy}
              ref={returnTo === profile.id ? previousCard : undefined}
              onClick={() => { select(profile.id); warn(''); }}>
              <span className="summary-head">{identity}</span>
              <span className="section-preview">
                {filled.slice(0, 3).map(([title]) => <span key={title}>{title}</span>)}
                {filled.length > 3 && <span>+{filled.length - 3}</span>}
                {!filled.length && 'Open to add details'}
              </span>
              <span className="view-link">View details <Icon name="arrow" /></span>
            </button>
          </div>;
          return <fieldset className="card profile-card" disabled={busy} key={profile.id} aria-label={profile.title}>
            <legend>{identity}</legend>
            <details className="view-details"><summary>View details</summary><Facts filled={filled} /></details>
            {mappings(profile)}
            {actions(profile)}
          </fieldset>;
        })}</div>
      </section>}
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}
