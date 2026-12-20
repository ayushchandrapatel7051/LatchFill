import { openSettings } from '../session';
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
import { useState, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { practice } from '../../../fixtures/profile';
import type { Snapshot } from '../../../packages/contracts/fields';
import { decide, initiallySelected } from '../../../packages/matcher';

type Props = {
  lock: () => void;
  initial: Unlocked | undefined;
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
  const initial = sample ? undefined : props.initial;
  const only = initial?.data.profiles.length === 1 ? initial.data.profiles[0] : undefined;
  const [profile, setProfile] = useState<Profile>(sample ? practice : only ??
    { id: 'empty', title: 'Empty temporary profile', results: [] });
  const [editing, edit] = useState(false);
  const [access, showAccess] = useState(props.hasVault && !sample && !initial);
  const [vault, setVault] = useState(initial);
  const [picking, pick] = useState(!!initial && !only);
  const [scan, setScan] = useState(props.scan);
  if (vault && picking) return <Frame footer={<VaultNav lock={props.lock} />}><Profiles vault={vault} origin={origin} signal={props.signal}
    update={setVault} choose={async current => {
      const fresh = await scanDocument(props.target, props.run);
      if (props.signal.aborted) return;
      setScan(fresh);
      setProfile(current);
      pick(false);
    }} /></Frame>;
  if (access) return <Frame>
    <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>
    <VaultAccess signal={props.signal} draft={profile.id === 'empty' ? undefined : profile}
      accept={current => {
        setVault(current);
        const [only] = current.data.profiles;
        if (only && current.data.profiles.length === 1) setProfile(only);
        else pick(true);
        showAccess(false);
      }}
      cancel={() => showAccess(false)} />
    <div className="actions split">
      <button type="button" className="btn text" onClick={() => void openSettings()}><Icon name="sliders" />Profile settings</button>
      <button type="button" className="btn text" onClick={props.lock}><Icon name="lock" />Lock now</button>
    </div>
  </Frame>;
  if (editing) return <Frame><Setup origin={origin} cancel={() => edit(false)}
    useOnce={draft => { setProfile(draft); edit(false); }} /></Frame>;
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

function Plan({ hasVault, progress, target, run, signal, scan, cancel, lock, profile, setup, saved, access, manage, persist }: Props & {
  profile: Profile;
  setup: () => void;
  persist: ((draft: Profile) => Promise<void>) | undefined;
  saved: boolean;
  manage: () => void;
  access: (() => void) | undefined;
}) {
  const { origin } = target;
  const [editing, edit] = useState('');
  type Override = { value: string; reason: string; source?: string };
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const rows = scan.fields.map(field => {
    const result = decide(field, profile);
    const mapped = remembered(profile, field, origin);
    const override = overrides[field.handle];
    const proposal = override ?? (mapped && { value: mapped.value, reason: 'Remembered detail · ' + mapped.label });
    if (result.state !== 'skip' && proposal && (result.entry || manualAllowed(field))) {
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
  function stage(handle: string, answer: Override) {
    setOverrides({ ...overrides, [handle]: answer });
    select(selected.filter(id => id !== handle));
    reveal(shown.filter(id => id !== handle));
  }
  const current = rows.find(row => row.handle === editing);
  if (!status && current && (current.entry || manualAllowed(current.field))) {
    return <Frame title={profile.title}><Answer field={current.field} profile={profile} origin={origin}
      entry={current.entry} persist={current.entry ? undefined : persist}
      close={doneEditing} stage={(value, reason) => {
        stage(editing, { value, reason });
        doneEditing();
      }} /></Frame>;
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
  // Answers the user can choose to fill. Selecting them is still followed by
  // the explicit Fill step, so nothing is written without approval.
  const available = rows.filter(row => row.value).slice(0, 50).map(row => row.handle);
  const everything = available.length > 0 && available.every(handle => selected.includes(handle));
  return <main className="app popup">
    <PopupBar title={profile.title} />
    <div className="scroll">
      <Heading>Review answers</Heading>
      <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>
      <div className="intro-actions">
        {!status && profile.id === 'empty' && <button type="button" className="btn primary" onClick={setup}>Quick setup</button>}
        {!status && !saved && access && (hasVault || profile.id !== 'empty') &&
          <button type="button" className="btn tonal" onClick={access}><Icon name="lock" />
            {profile.id === 'empty' ? 'Unlock vault' : 'Save in vault'}</button>}
        {!status && !saved && <button type="button" className="btn text" onClick={() => void openSettings()}>
          <Icon name="sliders" />Profile settings</button>}
      </div>
      {saved && <p className="vault-note"><Icon name="shield" />Saved profile · Unlocked until you lock or quit the browser.</p>}
      <p className="stats"><b>{scan.fields.length}</b> eligible · <b>{scan.protectedCount}</b> protected · <b>{scan.skipped}</b> skipped</p>
      {scan.truncated && <p className="notice"><Icon name="info" />Only part of this page was scanned.</p>}
      {scan.protectedCount > 0 && <p className="notice"><Icon name="info" />Payment, login and other protected fields stay blank.</p>}
      {scan.fields.some(field => field.mixedPayment) && <p className="notice"><Icon name="info" />
        Review contact and address answers carefully. This form also contains payment fields.</p>}
      {!scan.fields.length && <p className="notice"><Icon name="info" />
        {scan.protectedCount ? 'No eligible fields in this view. Login, payment and other protected sections may block suggestions.' :
          'No visible, empty fields with clear labels. Scroll the form to the fields you need, then reopen LatchFill.'}</p>}
      {!!scan.fields.length && <div className="toolbar-row">
        <label className="switch"><input type="checkbox" checked={masked} onChange={e => { reveal([]); mask(e.target.checked); }} /> Hide answers</label>
        {!status && available.length > 0 && <button type="button" className="btn text small"
          onClick={() => select(everything ? [] : available)}>
          {everything ? 'Clear selection' : 'Select all available (' + available.length + ')'}</button>}
      </div>}
      <ul className="rows">{rows.map(row => <li key={row.handle} className="row" data-state={row.state}
        data-selected={selected.includes(row.handle) || undefined}>
        <label className="row-main">
          <input type="checkbox" className="check" checked={selected.includes(row.handle)}
            disabled={!!status || !row.value || (!selected.includes(row.handle) && selected.length >= 50)}
            onChange={e => select(e.target.checked ? [...selected, row.handle] : selected.filter(id => id !== row.handle))} />
          <bdi className="row-label" id={'label-' + row.handle}>{row.label}</bdi>
        </label>
        <span className="badge" data-state={row.state}>
          {!row.value && row.state !== 'skip' && !row.entry && !manualAllowed(row.field) ? 'On site' : row.state}
        </span>
        {!status && !!row.alternatives?.length && <select className="source" aria-label={'Choose source for ' + row.label}
          value={overrides[row.handle]?.source ?? ''}
          onChange={e => {
            const source = row.alternatives?.find(item => item.label === e.target.value);
            if (source) stage(row.handle, { value: source.value, source: source.label, reason: source.label + ' from this profile.' });
          }}>
          <option value="" disabled>Choose a saved answer…</option>
          {row.alternatives.map(source => <option key={source.label} value={source.label}>
            {masked ? source.label : source.label + ' · ' + source.value}
          </option>)}
        </select>}
        {row.value && <div className="answer"><bdi>{masked && !shown.includes(row.handle) ? '••••••' : row.value}</bdi>
          {masked && <button type="button" className="btn text small" aria-label={'Reveal ' + row.label}
            aria-pressed={shown.includes(row.handle)} onClick={() =>
              reveal(shown.includes(row.handle) ? shown.filter(id => id !== row.handle) : [...shown, row.handle])}>
            {shown.includes(row.handle) ? 'Hide' : 'Reveal'}
          </button>}</div>}
        <div className="row-details">
          <small className="reason">{row.reason}</small>
          {!status && (row.entry || manualAllowed(row.field)) && (row.state !== 'skip' || overrides[row.handle]) &&
            <button type="button" className="btn text small choose" id={'choose-' + row.handle}
              aria-describedby={'label-' + row.handle} onClick={() => edit(row.handle)}>
              {row.entry ? 'Enter once' : 'Choose answer'}
            </button>}
        </div>
      </li>)}</ul>
    </div>
    <footer className="action-bar">
      <p className="selected-count" role="status">{status || selected.length + ' selected'}</p>
      {!!selected.length && !status && <p className="risk"><Icon name="alert" /><span>The site can read answers as soon as they’re inserted, before submission.</span></p>}
      {canUndo && <p className="risk"><Icon name="alert" /><span>Closing the popup ends undo. The site may already have read these answers.</span></p>}
      <div className="actions">
        {!status && selected.length > 0 && <button type="button" className="btn primary" onClick={approve}>
          Fill {selected.length} selected
        </button>}
        {canUndo && <button type="button" className="btn outlined" onClick={undo}><Icon name="undo" />Undo unchanged fields</button>}
        <button type="button" className={status && !canUndo ? 'btn primary' : 'btn outlined'} onClick={cancel}>
          {status || saved ? 'Close review' : 'Cancel'}</button>
      </div>
    </footer>
    {saved && <VaultNav lock={lock} manage={status ? undefined : manage} />}
  </main>;
}

// The popup header and scrolling body around a single screen.
export function PopupBar({ title }: { title?: string | undefined }) {
  return <header className="app-bar">
    <span className="brand"><Icon name="logo" />LatchFill</span>
    {title && <span className="profile-chip"><span className="avatar" aria-hidden="true">{[...title][0]?.toUpperCase()}</span>
      <bdi>{title}</bdi></span>}
  </header>;
}

function VaultNav({ manage, lock }: { manage?: (() => void) | undefined; lock: () => void }) {
  return <nav className="vault-nav" aria-label="Vault">
    {manage && <button type="button" className="btn text" onClick={manage}>
      <Icon name="user" />Switch profile</button>}
    <button type="button" className="btn text" onClick={() => void openSettings()}>
      <Icon name="sliders" />Settings</button>
    <button type="button" className="btn text" onClick={lock}>
      <Icon name="lock" />Lock now</button>
  </nav>;
}

function Frame({ title, children, footer }: { title?: string | undefined; children: ReactNode; footer?: ReactNode }) {
  return <main className="app popup"><PopupBar title={title} /><div className="scroll">{children}</div>{footer}</main>;
}
