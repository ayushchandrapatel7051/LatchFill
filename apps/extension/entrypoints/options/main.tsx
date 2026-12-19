import { createRoot } from 'react-dom/client';
import { Recovery } from '../../components/Recovery';
import '../style.css';

const root = createRoot(document.getElementById('root')!);

function locked(message = '') {
  root.render(<main>
    <strong>LatchFill</strong>
    <h1>Profiles</h1>
    <p>Open an HTTPS form and choose Quick setup in the toolbar review. Temporary profiles end when the review closes.</p>
    <button type="button" onClick={manage}>Manage vault</button>
    <p role="status">{message}</p>
  </main>);
}

function manage() {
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
      root.render(<main className="review">
        <strong>LatchFill</strong>
        <h1>Profiles</h1>
        <Recovery signal={signal} close={close} />
      </main>);
    });
  }).catch(() => locked('Unable to start vault management.'));
}

locked();
