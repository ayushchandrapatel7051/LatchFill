import { Heading } from './Heading';
import { Answer } from './Answer';
import { manualAllowed, remembered } from '../../../packages/matcher/manual';
import { revise } from '../../../packages/vault/codec';
import { commit } from '../../../packages/vault/repository';
import { Profiles } from './Profiles';
import { scanDocument } from '../../../packages/adapter/scan';
import type { Unlocked } from '../../../packages/vault/codec';
import { VaultAccess } from './VaultAccess';
import { Setup } from './Setup';
import type { Profile } from '../../../packages/contracts';
import { execute } from '../../../packages/adapter/execute';
import type { Target } from '../../../packages/contracts/target';
import { useState, useRef } from 'react';
import { practice } from '../../../fixtures/profile';
import type { Snapshot } from '../../../packages/contracts/fields';
import { decide, initiallySelected } from '../../../packages/matcher';

type Props = {
  hasVault: boolean;
  progress: (message: string) => void;
  target: Target;
  run: string;
  signal: AbortSignal;
  scan: Snapshot;
  cancel: () => void;
};

export function Review(props: Props) {
  const origin = props.target.origin;
  const sample = import.meta.env.MODE === 'fixture' && origin === 'https://placement.example';
  const [profile, setProfile] = useState<Profile>(sample ? practice :
    { id: 'empty', title: 'Empty temporary profile', results: [] });
  const [editing, edit] = useState(false);
  const [access, showAccess] = useState(props.hasVault && !sample);
  const [vault, setVault] = useState<Unlocked>();
  const [picking, pick] = useState(false);
  const [scan, setScan] = useState(props.scan);
  if (vault && picking) return <Profiles vault={vault} origin={origin} signal={props.signal}
    close={props.cancel} update={setVault} choose={async current => {
      const fresh = await scanDocument(props.target, props.run);
      if (props.signal.aborted) return;
      setScan(fresh);
      setProfile(current);
      pick(false);
    }} />;
  if (access) return <main>
    <strong>LatchFill</strong>
    <p dir="ltr">{origin}</p>
    <VaultAccess signal={props.signal} draft={profile.id === 'empty' ? undefined : profile}
      accept={current => {
        setVault(current);
        const [only] = current.data.profiles;
        if (only && current.data.profiles.length === 1) setProfile(only);
        else pick(true);
        showAccess(false);
      }}
      cancel={() => showAccess(false)} />
    <button type="button" onClick={() => void chrome.runtime.openOptionsPage()}>Profile settings</button>
    <button type="button" onClick={props.cancel}>Lock now</button>
  </main>;
  if (editing) return <Setup origin={origin} cancel={() => edit(false)}
    useOnce={draft => { setProfile(draft); edit(false); }} />;
  return <Plan key={profile.id} {...props} scan={scan} profile={profile} saved={!!vault} manage={() => pick(true)}
    persist={vault && (async draft => {
      if (profile.id !== draft.id || props.signal.aborted) throw Error();
      const next = await revise(vault, { schemaVersion: 1,
        profiles: vault.data.profiles.map(p => p.id === draft.id ? draft : p) });
      await commit(vault.envelope, next.envelope, props.signal);
      props.signal.throwIfAborted();
      setVault(next);
      setProfile(draft);
    })}
    access={sample ? undefined : () => showAccess(true)} setup={() => edit(true)} />;
}

function Plan({ hasVault, progress, target, run, signal, scan, cancel, profile, setup, saved, access, manage, persist }: Props & {
  profile: Profile;
  setup: () => void;
  persist: ((draft: Profile) => Promise<void>) | undefined;
  saved: boolean;
  manage: () => void;
  access: (() => void) | undefined;
}) {
  const { origin } = target;
  const [editing, edit] = useState('');
  const [overrides, setOverrides] = useState<Record<string, { value: string; reason: string }>>({});
  const rows = scan.fields.map(field => {
    const result = decide(field, profile);
    const mapped = remembered(profile, field, origin);
    const override = overrides[field.handle];
    const proposal = override ?? (mapped && { value: mapped.value, reason: 'Remembered detail · ' + mapped.label });
    if (result.state !== 'skip' && proposal && manualAllowed(field)) {
      return { ...result, ...proposal, state: proposal.value ? 'review' as const : 'skip' as const,
        label: field.label, field };
    }
    return { ...result, label: field.label, field };
  });
  const [selected, select] = useState(() => rows.filter(initiallySelected).slice(0, 50).map(r => r.handle));
  const [shown, reveal] = useState<string[]>([]);
  const [masked, mask] = useState(false);
  const consumed = useRef(false);
  const [status, report] = useState('');
  const written = useRef<string[]>([]);
  const [canUndo, allowUndo] = useState(false);
  function doneEditing() {
    edit('');
    requestAnimationFrame(() => document.getElementById('choose-' + editing)?.focus());
  }
  const current = rows.find(row => row.handle === editing);
  if (!status && current && manualAllowed(current.field)) {
    return <Answer field={current.field} profile={profile} origin={origin} persist={persist}
      close={doneEditing} stage={(value, reason) => {
        setOverrides({ ...overrides, [editing]: { value, reason } });
        select(selected.filter(handle => handle !== editing));
        doneEditing();
      }} />;
  }
  async function undo() {
    const handles = written.current.splice(0).reverse();
    if (!handles.length || signal.aborted) return;
    allowUndo(false);
    report('Restoring unchanged fields…');
    const deadline = Math.min(Date.now() + 30_000, target.expiresAt);
    let restored = 0;
    let skipped = 0;
    for (const handle of handles) {
      if (signal.aborted) return;
      const outcome = await execute(target, run, { op: 'undo', handle, deadline });
      if (outcome === 'restored') restored++;
      else if (outcome === 'skipped') skipped++;
      else {
        report(restored + ' restored. Undo stopped. Check the form for remaining answers.');
        return;
      }
    }
    report(restored + ' restored · ' + skipped + ' left unchanged');
  }
  async function approve() {
    if (consumed.current || signal.aborted || !selected.length || selected.length > 50) return;
    consumed.current = true;
    const deadline = Math.min(Date.now() + 30_000, target.expiresAt);
    const batch = rows.filter(row => selected.includes(row.handle) && row.value);
    let verified = 0;
    let skipped = 0;
    let warning = '';
    report('Filling approved answers…');
    for (const { handle, value, optionId } of batch) {
      if (signal.aborted || !value) return;
      progress(verified + ' verified. A write may still be in progress.');
      const outcome = await execute(target, run, { op: 'apply', handle, value: optionId ?? value, deadline });
      if (outcome === 'verified') {
        verified++;
        written.current.push(handle);
      }
      else if (outcome === 'skipped') skipped++;
      else {
        warning = outcome === 'expired' ? ' Review expired. Start again.' :
          ' Unverified write. Check the site before continuing.';
        break;
      }
    }
    progress(verified + ' verified.' + warning);
    allowUndo(verified > 0);
    report(verified + ' verified · ' + skipped + ' skipped' +
      (skipped ? ' because the field changed or rejected the format.' : '') + warning);
  }
  return <main className="review">
    <header><strong>LatchFill</strong><span>{profile.title}</span></header>
    <Heading>Review answers</Heading>
    <p className="destination" dir="ltr">{origin}</p>
    {!status && profile.id === 'empty' && <button type="button" onClick={setup}>Quick setup</button>}
    {!status && !saved && access && (hasVault || profile.id !== 'empty') && <button type="button" onClick={access}>
      {profile.id === 'empty' ? 'Unlock vault' : 'Save in vault'}
    </button>}
    {saved && !status && <button type="button" onClick={manage}>Switch or manage profiles</button>}
    {!status && !saved && <button type="button" onClick={() => void chrome.runtime.openOptionsPage()}>Profile settings</button>}
    {saved && <p>Saved profile · Closing locks the vault.</p>}
    <p>{scan.fields.length} eligible · {scan.protectedCount} protected · {scan.skipped} skipped</p>
    {scan.truncated && <p>Only part of this page was scanned.</p>}
    {scan.protectedCount > 0 && <p>Protected fields such as verification codes stay blank.</p>}
    {!scan.fields.length && <p>No visible, empty fields with clear labels. Scroll the form to the fields you need, then reopen LatchFill.</p>}
    {!!scan.fields.length && <label><input type="checkbox" checked={masked} onChange={e => { reveal([]); mask(e.target.checked); }} /> Hide answers</label>}
    <ul>{rows.map(row => <li key={row.handle}>
      <label>
        <input type="checkbox" checked={selected.includes(row.handle)}
          disabled={!!status || !row.value || (!selected.includes(row.handle) && selected.length >= 50)}
          onChange={e => select(e.target.checked ? [...selected, row.handle] : selected.filter(id => id !== row.handle))} />
        <bdi>{row.label}</bdi>
      </label>
      <span className="state">{row.state}</span>
      {row.value && <div className="answer">{masked && !shown.includes(row.handle) ? '••••••' : row.value}
        {masked && <button type="button" aria-label={'Reveal ' + row.label}
          aria-pressed={shown.includes(row.handle)} onClick={() =>
            reveal(shown.includes(row.handle) ? shown.filter(id => id !== row.handle) : [...shown, row.handle])}>
          {shown.includes(row.handle) ? 'Hide' : 'Reveal'}
        </button>}</div>}
      <small>{row.reason}</small>
      {!status && manualAllowed(row.field) && (row.state !== 'skip' || overrides[row.handle]) &&
        <button type="button" id={'choose-' + row.handle} onClick={() => edit(row.handle)}>Choose answer</button>}
    </li>)}</ul>
    <footer>
    <p role="status">{status || selected.length + ' selected'}</p>
    {!!selected.length && !status && <aside>The site can read answers as soon as they’re inserted, before submission.</aside>}
    {!status && selected.length > 0 && <button type="button" onClick={approve}>
      Fill {selected.length} selected
    </button>}
    {canUndo && <>
      <p>Closing the popup ends undo. The site may already have read these answers.</p>
      <button type="button" onClick={undo}>Undo unchanged fields</button>
    </>}
    <button type="button" onClick={cancel}>{saved ? 'Lock now' : status ? 'Close review' : 'Cancel'}</button>
    </footer>
  </main>;
}
