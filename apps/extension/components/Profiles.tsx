import { Heading } from './Heading';
import { useRef, useState } from 'react';
import { revise, type Unlocked } from '../../../packages/vault/codec';
import { commit } from '../../../packages/vault/repository';
import type { Profile } from '../../../packages/contracts';
import { Setup } from './Setup';

export function Profiles({ vault, origin, signal, update, choose, close }: {
  vault: Unlocked;
  origin: string;
  signal: AbortSignal;
  update: (next: Unlocked) => void;
  choose: (profile: Profile) => Promise<void>;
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
      <main className="review">
        <strong>LatchFill</strong>
        <Heading>Choose a profile</Heading>
        <p dir="ltr">{origin}</p>
        <p>Choosing a profile starts a fresh scan. Previous selections are discarded.</p>
        {profiles.map(profile => <fieldset disabled={busy} key={profile.id}>
          <legend><bdi>{profile.title}</bdi></legend>
          {profile.bindings?.map(binding => <div key={binding.origin + binding.fingerprint}>
            <bdi>{binding.origin}</bdi> · {profile.custom?.find(c => c.id === binding.customId)?.label} · {binding.created}
            <button type="button" onClick={() => void attempt(() => save(profiles.map(p =>
              p.id === profile.id ? { ...p, bindings: p.bindings!.filter(b => b !== binding) } : p)))}>
              Forget mapping
            </button>
          </div>)}
          {deleting === profile.id ? <>
            <p>Delete this profile and its saved mappings? Backups and website entries will remain.</p>
            <button type="button" onClick={() => void attempt(() =>
              save(profiles.filter(item => item.id !== profile.id)))}>Confirm deletion</button>
            <button type="button" onClick={() => remove(undefined)}>Keep profile</button>
          </> : <>
            <button type="button" onClick={() => void attempt(() => choose(profile))}>Review with this profile</button>
            <button type="button" onClick={() => edit(profile)}>Edit</button>
            <button type="button" onClick={() => remove(profile.id)}>Delete</button>
          </>}
        </fieldset>)}
        <button type="button" disabled={busy || profiles.length >= 20} onClick={() => edit('new')}>Add profile</button>
        <button type="button" onClick={close}>Lock now</button>
      </main>}
    {error && <p role="alert">{error}</p>}
  </>;
}
