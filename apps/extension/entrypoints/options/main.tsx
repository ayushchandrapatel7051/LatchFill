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
import '../style.css';

const root = createRoot(document.getElementById('root')!);
type Section = 'profiles' | 'vault';
// The open settings session, if any. Switching sections locks it first.
let session: { section: Section; close: (message?: unknown) => void } | undefined;

function Shell({ section, state, children }: { section: Section; state: string; children: ReactNode }) {
  const item = (name: Section, label: string, icon: IconName) => <button type="button" className="rail-item"
    aria-current={section === name ? 'page' : undefined}
    onClick={() => { if (session?.section !== name) manage(name === 'vault'); }}>
    <Icon name={icon} />{label}
  </button>;
  return <div className="app settings">
    <nav className="rail" aria-label="Settings">
      <span className="brand"><Icon name="logo" />LatchFill</span>
      {item('profiles', 'Profiles', 'user')}
      {item('vault', 'Vault and backup', 'key')}
      <p className="lock-state"><Icon name="lock" />{state}</p>
    </nav>
    <main className="settings-main">{children}</main>
  </div>;
}

function locked(message = '', section: Section = 'profiles') {
  root.render(<Shell section={section} state="Locked">
    <section className="screen">
      <h1>Profiles</h1>
      <div className="card locked-card">
        <div className="hero-icon"><Icon name="lock" /></div>
        <div className="stack">
          <h2>Your vault is locked</h2>
          <p className="muted">Unlock to view or edit saved answers, or to back up the vault. To fill a form, click the LatchFill button in the toolbar.</p>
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

function Settings({ existing, signal, close }: {
  existing: boolean; signal: AbortSignal; close: () => void;
}) {
  const [vault, setVault] = useState<Unlocked>();
  const [draft, setDraft] = useState<Profile>();
  const [editing, edit] = useState(!existing);
  const state = vault ? 'Unlocked. Locks after 5 minutes idle.' : editing && !existing ? 'Nothing saved yet' : 'Locked';
  return <Shell section="profiles" state={state}>
    {vault ? <Profiles vault={vault} origin="" signal={signal} update={setVault} close={close} /> :
      editing ? <Setup origin="" initial={draft} onboarding cancel={close}
        useOnce={profile => { setDraft(profile); edit(false); }} /> :
      <section className="screen narrow">
        <VaultAccess signal={signal} draft={draft} accept={setVault}
          cancel={() => existing ? close() : edit(true)} />
      </section>}
  </Shell>;
}

function manage(recovery: boolean) {
  const section: Section = recovery ? 'vault' : 'profiles';
  session?.close();
  let end: ((message?: unknown) => void) | undefined;
  // The newest session takes over. If the toolbar popup or another settings
  // page takes the lock, this one aborts and locks itself.
  void navigator.locks.request('latchfill-session', { steal: true }, () => new Promise<void>(finish => {
    const controller = new AbortController();
    const { signal } = controller;
    const started = Date.now();
    const absolute = started + 900000;
    let deadline = started + 300000;
    let timer = setTimeout(close, 300000);
    // Buttons pass their click event here, so accept only a text message.
    function close(message?: unknown) {
      if (signal.aborted) return;
      clearTimeout(timer);
      controller.abort();
      if (session?.close === close) session = undefined;
      locked(typeof message === 'string' ? message : 'Session locked.', section);
      finish();
    }
    end = close;
    session = { section, close };
    function check(event: Event) {
      const now = Date.now();
      if (now < started || now >= deadline) {
        event.stopImmediatePropagation();
        event.preventDefault();
        close();
      } else if (event.isTrusted && ['keydown', 'click', 'input'].includes(event.type)) {
        deadline = Math.min(now + 300000, absolute);
        clearTimeout(timer);
        timer = setTimeout(close, deadline - now);
      }
    }
    for (const type of ['keydown', 'input', 'click', 'submit', 'focus', 'visibilitychange']) {
      window.addEventListener(type, check, { signal, capture: true });
    }
    window.addEventListener('pagehide', () => close(), { signal });
    if (!recovery) {
      void readVault(signal).then(raw => {
        if (!signal.aborted) root.render(<Settings existing={raw !== undefined} signal={signal} close={close} />);
      }).catch(() => close());
      return;
    }
    root.render(<Shell section="vault" state="Open. Locks after 5 minutes idle.">
      <Recovery signal={signal} close={close} />
    </Shell>);
  })).catch((error: unknown) => {
    const stolen = error instanceof DOMException && error.name === 'AbortError';
    const message = stolen ? 'Locked because LatchFill was opened from the toolbar or another tab. Unsaved changes were discarded.' :
      'Unable to start vault management.';
    if (end) end(message);
    else locked(message, section);
  });
}

if (location.hash === '#setup') {
  history.replaceState(null, '', location.pathname);
  manage(false);
} else locked();
