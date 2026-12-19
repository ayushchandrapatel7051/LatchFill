import { Heading } from '../../components/Heading';
import { release } from '../../../../packages/adapter/execute';
import { Review } from '../../components/Review';
import { scanDocument } from '../../../../packages/adapter/scan';
import { createRoot } from 'react-dom/client';
import { connected } from '../../../../packages/adapter/target';
import { tokenPattern, validTarget } from '../../../../packages/contracts/target';
import { exchange } from '../../lib/offers';
import '../style.css';

const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const root = createRoot(document.getElementById('root')!);

function unavailable(title = 'No form connected', progress = '') {
  root.render(<main>
    <strong>LatchFill</strong>
    <Heading>{title}</Heading>
    {progress && <p role="alert">{progress} No further writes will be sent. Undo has ended.</p>}
    <p>Open a supported HTTPS page and click the toolbar button again.</p>
    <button type="button" onClick={() => window.close()}>Close review</button>
  </main>);
}

void navigator.locks.request('latchfill-session', { ifAvailable: true }, async lock => {
  const target = await exchange(token);
  if (!tokenPattern.test(token) || !target) return unavailable();
  if (!lock) return unavailable('Another review is open');
  if (!await connected(target, token)) return unavailable('Page changed');
  const scan = await scanDocument(target, token);
  await new Promise<void>(finish => {
    let progress = '';
    const owner = new AbortController();
    const stop = () => {
      if (owner.signal.aborted) return;
      owner.abort();
      void release(target, token).catch(() => undefined);
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.tabs.onRemoved.removeListener(removed);
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      unavailable('Review expired', progress);
      finish();
    };
    const check = () => {
      if (!validTarget(target, Date.now())) return stop();
      void connected(target, token).then(ok => { if (!ok) stop(); }, stop);
    };
    const guard = (event: Event) => {
      if (validTarget(target, Date.now())) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      stop();
    };
    for (const type of ['click', 'keydown', 'submit', 'input']) {
      window.addEventListener(type, guard, { capture: true, signal: owner.signal });
    }
    const removed = (id: number) => { if (id === target.tabId) stop(); };
    const updated = (id: number, change: { status?: string | undefined, url?: string | undefined }) => {
      if (id === target.tabId && (change.status === 'loading' || change.url)) stop();
    };
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.onRemoved.addListener(removed);
    const timer = setTimeout(stop, target.expiresAt - Date.now());
    window.addEventListener('pagehide', stop);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    root.render(<Review progress={message => { progress = message; }} target={target} run={token} signal={owner.signal} scan={scan} cancel={() => { stop(); window.close(); }} />);
  });
}).catch(() => unavailable());
