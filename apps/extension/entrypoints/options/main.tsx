import { hasSession, lockAndClose, resumeVault } from '../../session';
import { useState, type ReactNode } from 'react';
import { readVault } from '../../../../packages/vault/repository';
import type { Profile } from '../../../../packages/contracts';
import type { Unlocked } from '../../../../packages/vault/codec';
import { Setup } from '../../components/Setup';
import { Profiles } from '../../components/Profiles';
import { VaultAccess } from '../../components/VaultAccess';
import { createRoot } from 'react-dom/client';
import { Recovery } from '../../components/Recovery';
import { Icon, type IconName } from '../../components/Icon';
import { sampleProfiles } from '../../../../fixtures/samples';
import { samplesEnabled } from '../../samples';
import documents from '../../documents.json';
import '../style.css';

const root = createRoot(document.getElementById('root')!);
type Section = 'profiles' | 'vault';
// The open settings session, if any. Switching sections releases the view but keeps the browser unlock.
let session: { section: Section; close: (message?: unknown) => void } | undefined;

function Shell({ section, state, children }: { section: Section; state: string; children: ReactNode }) {
  const item = (name: Section, label: string, icon: IconName) => <button type="button" className="rail-item"
    aria-current={section === name ? 'page' : undefined}
    onClick={() => { if (session?.section !== name) manage(name === 'vault'); }}>
    <Icon name={icon} />{label}
  </button>;
  return <div className="app settings">
    <nav className="rail" aria-label="Settings">
      <span className="brand"><Icon name="logo" />LatchFill{samplesEnabled && <span className="build-tag">Samples build</span>}</span>
      {item('profiles', 'Profiles', 'user')}
      {item('vault', 'Vault and backup', 'key')}
      <p className="lock-state"><Icon name="lock" />{state}</p>
      <div className="legal-links">
        {documents.map(({ label, path }) =>
          <a key={path} href={'/' + path} target="_blank" rel="noopener noreferrer">{label}</a>)}
      </div>
    </nav>
    <main className="settings-main">{children}</main>
  </div>;
}

function inactive(message = '', section: Section = 'profiles') {
  root.render(<Shell section={section} state="View closed">
    <section className="screen">
      <h1>Profiles</h1>
      <div className="card locked-card">
        <div className="hero-icon"><Icon name="lock" /></div>
        <div className="stack">
          <h2>Open your vault</h2>
          <p className="muted">View or edit saved answers, or back up the vault. To fill a form, click the LatchFill button in the toolbar.</p>
          <div className="actions wrap">
            <button type="button" className="btn primary" onClick={() => manage(false)}>View or edit profiles</button>
            <button type="button" className="btn outlined" onClick={() => manage(true)}>Manage vault</button>
          </div>
          <p className="form-status" role="status">{message}</p>
        </div>
      </div>
    </section>
  </Shell>);
}

function Settings({ existing, initial, notice, signal, close }: {
  initial: Unlocked | undefined;
  /** A status shown above the saved profiles, such as a completed restore. */
  notice: string;
  existing: boolean; signal: AbortSignal; close: (message?: unknown) => void;
}) {
  const [vault, setVault] = useState(initial);
  const [draft, setDraft] = useState<Profile>();
  const [extra, setExtra] = useState<Profile[]>([]);
  const [editing, edit] = useState(!existing);
  const state = vault ? 'Unlocked until you lock or quit the browser.' : editing && !existing ? 'Nothing saved yet' : 'Locked';
  return <Shell section="profiles" state={state}>
    {vault ? <Profiles vault={vault} origin="" signal={signal} update={setVault} notice={vault === initial ? notice : ''} backUp={() => manage(true)}
      close={() => void lockAndClose(() => close('Session locked.'))} /> :
      editing ? <Setup origin="" initial={draft} onboarding cancel={close}
        useOnce={profile => { setDraft(profile); setExtra([]); edit(false); }}
        useSamples={samplesEnabled ? () => {
          const [first, ...rest] = sampleProfiles();
          setDraft(first);
          setExtra(rest);
          edit(false);
        } : undefined} /> :
      <section className="screen narrow">
        <VaultAccess signal={signal} draft={draft} extra={extra} accept={setVault}
          cancel={() => existing ? close() : edit(true)} />
      </section>}
  </Shell>;
}

function manage(recovery: boolean, notice = '') {
  const section: Section = recovery ? 'vault' : 'profiles';
  session?.close();
  let end: ((message?: unknown) => void) | undefined;
  // The newest session takes over. If the toolbar popup or another settings
  // page takes the lock, this one aborts and closes its view.
  void navigator.locks.request('latchfill-session', { steal: true }, () => new Promise<void>(finish => {
    const controller = new AbortController();
    const { signal } = controller;
    // Buttons pass their click event here, so accept only a text message.
    function close(message?: unknown) {
      if (signal.aborted) return;
      controller.abort();
      if (session?.close === close) session = undefined;
      inactive(typeof message === 'string' ? message : '', section);
      finish();
    }
    end = close;
    session = { section, close };
    window.addEventListener('pagehide', () => close(), { signal });
    if (!recovery) {
      void readVault(signal).then(async raw => {
        const initial = await resumeVault(raw);
        if (!signal.aborted) root.render(<Settings initial={initial} notice={notice} existing={raw !== undefined}
          signal={signal} close={close} />);
      }).catch(() => close());
      return;
    }
    root.render(<Shell section="vault" state="Vault management">
      <Recovery signal={signal} close={() => void lockAndClose(() => close('Session locked.'))}
        restored={message => manage(false, message)} />
    </Shell>);
  })).catch((error: unknown) => {
    const stolen = error instanceof DOMException && error.name === 'AbortError';
    const message = stolen ? 'This view closed when LatchFill opened elsewhere. Unsaved changes were discarded.' :
      'Unable to start vault management.';
    if (end) end(message);
    else inactive(message, section);
  });
}

// A previous lock message becomes stale if another view unlocks the vault.
window.addEventListener('focus', () => {
  if (!session) void hasSession().then(active => {
    if (!session && active) inactive();
  });
});

// Opening or refreshing settings goes straight to the profiles: the saved
// profiles while this browser session is unlocked, the passphrase form when it
// is locked, or setup when nothing is saved yet.
if (location.hash === '#setup' || location.hash === '#profiles') history.replaceState(null, '', location.pathname);
manage(false);
