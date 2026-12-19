import { useState } from 'react';
import { readVault } from '../../../../packages/vault/repository';
import type { Profile } from '../../../../packages/contracts';
import type { Unlocked } from '../../../../packages/vault/codec';
import { Setup } from '../../components/Setup';
import { Profiles } from '../../components/Profiles';
import { VaultAccess } from '../../components/VaultAccess';
import { createRoot } from 'react-dom/client';
import { Recovery } from '../../components/Recovery';
import '../style.css';

const root = createRoot(document.getElementById('root')!);

function locked(message = '') {
  root.render(<main>
    <strong>LatchFill</strong>
    <h1>Profiles</h1>
    <p>View or edit your saved answers here. Use the toolbar popup to review a form.</p>
    <button type="button" onClick={() => manage(false)}>View or edit profiles</button>
    <button type="button" onClick={() => manage(true)}>Manage vault</button>
    <p role="status">{message}</p>
  </main>);
}

function Settings({ existing, signal, close }: {
  existing: boolean; signal: AbortSignal; close: () => void;
}) {
  const [vault, setVault] = useState<Unlocked>();
  const [draft, setDraft] = useState<Profile>();
  const [editing, edit] = useState(!existing);
  if (vault) return <Profiles vault={vault} origin="" signal={signal} update={setVault} close={close} />;
  if (editing) return <Setup origin="" initial={draft} onboarding cancel={close}
    useOnce={profile => { setDraft(profile); edit(false); }} />;
  return <main className="review">
    <strong>LatchFill</strong>
    <VaultAccess signal={signal} draft={draft} accept={setVault}
      cancel={() => existing ? close() : edit(true)} />
  </main>;
}

function manage(recovery: boolean) {
  void navigator.locks.request('latchfill-session', { ifAvailable: true }, lock => {
    if (!lock) return locked('Another session is open. Lock it and try again.');
    return new Promise<void>(finish => {
      const controller = new AbortController();
      const { signal } = controller;
      const started = Date.now();
      const absolute = started + 900000;
      let deadline = started + 300000;
      let timer = setTimeout(close, 300000);
      function close() {
        clearTimeout(timer);
        controller.abort();
        locked('Session locked.');
        finish();
      }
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
      window.addEventListener('pagehide', close, { signal });
      if (!recovery) {
        void readVault(signal).then(raw => {
          if (!signal.aborted) root.render(<Settings existing={raw !== undefined} signal={signal} close={close} />);
        }).catch(close);
        return;
      }
      root.render(<main className="review">
        <strong>LatchFill</strong>
        <h1>Profiles</h1>
        <Recovery signal={signal} close={close} />
      </main>);
    });
  }).catch(() => locked('Unable to start vault management.'));
}

if (location.hash === '#setup') {
  history.replaceState(null, '', location.pathname);
  manage(false);
} else locked();
