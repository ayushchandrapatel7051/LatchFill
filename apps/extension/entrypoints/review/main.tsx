import { readVault } from '../../../../packages/vault/repository';
import { Heading } from '../../components/Heading';
import { release } from '../../../../packages/adapter/execute';
import { Review } from '../../components/Review';
import { scanDocument } from '../../../../packages/adapter/scan';
import { createRoot } from 'react-dom/client';
import { capture, connected } from '../../../../packages/adapter/target';
import { validTarget } from '../../../../packages/contracts/target';
import '../style.css';
import './popup.css';

const token = crypto.randomUUID().replaceAll('-', '');
const root = createRoot(document.getElementById('root')!);

function unavailable(title = 'No form connected', progress = '') {
  root.render(<main>
    <strong>LatchFill</strong>
    <Heading>{title}</Heading>
    {progress && <p role="alert">{progress} No further writes will be sent. Undo has ended.</p>}
    <p>{title === 'Another review is open' ? 'Lock your open profile settings or other review, then try again.' :
      'Open a supported HTTPS page and click the toolbar button again.'}</p>
    <button type="button" onClick={() => void chrome.runtime.openOptionsPage()}>Profile settings</button>
    <button type="button" onClick={() => window.close()}>Close review</button>
  </main>);
}

// Resolve the invoked tab once, before any lock, unlock or UI work. Never
// retarget an existing review when focus changes.
const invoked = chrome.extension.getViews({ type: 'popup' }).includes(window)
  ? chrome.tabs.query({ active: true, currentWindow: true })
  : Promise.resolve([]);
void navigator.locks.request('latchfill-session', { ifAvailable: true }, async lock => {
  if (!lock) return unavailable('Another review is open');
  const tabs = await invoked;
  if (tabs.length !== 1 || !tabs[0]) return unavailable();
  const target = await capture(tabs[0], token);
  if (!target) return unavailable();
  if (!await connected(target, token)) return unavailable('Page changed');
  const [scan, hasVault] = await Promise.all([
    scanDocument(target, token),
    readVault(new AbortController().signal).then(record => record !== undefined),
  ]);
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
    root.render(<Review hasVault={hasVault} progress={message => { progress = message; }} target={target} run={token} signal={owner.signal} scan={scan} cancel={() => { stop(); window.close(); }} />);
  });
}).catch(() => unavailable());
