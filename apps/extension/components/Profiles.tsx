import { detailKeys, details } from '../../../packages/profiles/details';
import { modules } from '../../../packages/profiles/setup';
import type { ModuleKey } from '../../../packages/contracts';
import { Heading } from './Heading';
import { useRef, useState } from 'react';
import { revise, type Unlocked } from '../../../packages/vault/codec';
import { commit } from '../../../packages/vault/repository';
import type { Profile } from '../../../packages/contracts';
import { Setup } from './Setup';
import { Icon } from './Icon';

type Group = [string, [string, string | undefined][]];

function groups(profile: Profile) {
  const sections = [...new Set<ModuleKey>([...Object.keys(modules) as ModuleKey[], ...detailKeys.map(k => details[k][0])])];
  const all: Group[] = [
    ['Contact', [['Full name', profile.fullName], ['Personal email', profile.personalEmail],
      ['College email', profile.collegeEmail], ['Phone', profile.phone]]],
    ...sections.map((key): Group => [key, [[modules[key], profile.modules?.[key]],
      ...detailKeys.filter(k => details[k][0] === key).map((k): [string, string | undefined] => [details[k][1], profile.details?.[k]])]]),
    ['Results', profile.results.map((r): [string, string] => [r.metric + ' · Semester ' + r.semester, r.value + ' / ' + r.scale])],
    ['Custom details', (profile.custom ?? []).map((c): [string, string] => [c.label, c.value])],
  ];
  return all.map(([title, items]): Group => [title, items.filter(([, value]) => value)]).filter(([, items]) => items.length);
}

function Facts({ profile }: { profile: Profile }) {
  const filled = groups(profile);
  if (!filled.length) return <p className="muted">No saved details yet. Choose Edit to add them.</p>;
  return <div className="facts">{filled.map(([title, items]) => <section key={title}>
    <h3>{title}</h3>
    <dl>{items.map(([label, value], index) => <div key={index}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
  </section>)}</div>;
}

export function Profiles({ vault, origin, signal, update, choose, close }: {
  vault: Unlocked;
  origin: string;
  signal: AbortSignal;
  update: (next: Unlocked) => void;
  choose?: (profile: Profile) => Promise<void>;
  close: () => void;
}) {
  const { profiles } = vault.data;
  const [draft, edit] = useState<Profile | 'new'>();
  const [deleting, remove] = useState<string>();
  const [error, warn] = useState('');
  const [busy, disable] = useState(false);
  const pending = useRef(false);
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
    edit(undefined);
    remove(undefined);
  }
  return <>
    {draft ? <Setup origin={origin} initial={draft === 'new' ? undefined : draft} saving busy={busy}
      cancel={() => { edit(undefined); warn(''); }}
      useOnce={profile => void attempt(() => save(draft === 'new' ? [...profiles, profile] :
        profiles.map(item => item.id === profile.id ? profile : item)))} /> :
      <section className="screen">
        <div className="content-head">
          <div>
            <Heading>{choose ? 'Choose a profile' : 'Saved profiles'}</Heading>
            {origin && <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>}
            <p className="lede">{choose ? 'Choosing a profile starts a fresh scan. Previous selections are discarded.' :
              'Lock when finished, then use the toolbar on a form.'}</p>
          </div>
          <div className="head-actions">
            <button type="button" className="btn outlined" disabled={busy || profiles.length >= 20} onClick={() => edit('new')}>
              <Icon name="plus" />Add profile</button>
            <button type="button" className="btn primary" onClick={close}><Icon name="lock" />Lock now</button>
          </div>
        </div>
        <div className="profile-grid">{profiles.map(profile => {
          const total = groups(profile).reduce((sum, [, items]) => sum + items.length, 0);
          return <fieldset className="card profile-card" disabled={busy} key={profile.id} aria-label={profile.title}>
            <legend>
              <span className="avatar" aria-hidden="true">{[...profile.title][0]?.toUpperCase()}</span>
              <span className="profile-name"><bdi>{profile.title}</bdi>
                <small>{total === 1 ? '1 saved detail' : total + ' saved details'}</small></span>
            </legend>
            {choose ? <details className="view-details"><summary>View details</summary><Facts profile={profile} /></details> :
              <Facts profile={profile} />}
            {!!profile.bindings?.length && <div className="mappings"><h3>Remembered fields</h3>
              {profile.bindings.map(binding => <div className="mapping" key={binding.origin + binding.fingerprint}>
                <span><bdi>{binding.origin}</bdi> · {profile.custom?.find(c => c.id === binding.customId)?.label} · {binding.created}</span>
                <button type="button" className="btn text small" onClick={() => void attempt(() => save(profiles.map(p =>
                  p.id === profile.id ? { ...p, bindings: p.bindings!.filter(b => b !== binding) } : p)))}>
                  Forget mapping
                </button>
              </div>)}</div>}
            {deleting === profile.id ? <div className="confirm">
              <p>Delete this profile and its saved mappings? Backups and website entries will remain.</p>
              <div className="actions wrap">
                <button type="button" className="btn danger-fill" onClick={() => void attempt(() =>
                  save(profiles.filter(item => item.id !== profile.id)))}>Confirm deletion</button>
                <button type="button" className="btn text" onClick={() => remove(undefined)}>Keep profile</button>
              </div>
            </div> : <div className="card-actions">
              {choose && <button type="button" className="btn primary" onClick={() => void attempt(() => choose(profile))}>Review with this profile</button>}
              <button type="button" className="btn text" onClick={() => edit(profile)}>Edit</button>
              <button type="button" className="btn text danger" onClick={() => remove(profile.id)}>Delete</button>
            </div>}
          </fieldset>;
        })}</div>
      </section>}
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}
