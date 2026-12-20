import { lockAndClose, resumeVault, openSettings } from '../../session';
import { readVault } from '../../../../packages/vault/repository';
import { Heading } from '../../components/Heading';
import { release } from '../../../../packages/adapter/execute';
import { Review } from '../../components/Review';
import { scanDocument } from '../../../../packages/adapter/scan';
import { createRoot } from 'react-dom/client';
import { capture, connected } from '../../../../packages/adapter/target';
import { validTarget } from '../../../../packages/contracts/target';
import { Icon } from '../../components/Icon';
import '../style.css';
import './popup.css';

const token = crypto.randomUUID().replaceAll('-', '');
const root = createRoot(document.getElementById('root')!);

const explain: Record<string, string> = {
  'No form connected': 'Open a supported HTTPS page and click the toolbar button again.',
  'Review closed': 'LatchFill was opened from another tab or from settings, so this review stopped. Click the toolbar button to start again.',
};

function unavailable(title = 'No form connected', progress = '') {
  root.render(<main className="app popup">
    <header className="app-bar"><span className="brand"><Icon name="logo" />LatchFill</span></header>
    <div className="scroll center">
      <div className="hero-icon muted-icon"><Icon name={title === 'No form connected' ? 'globe' : 'lock'} /></div>
      <Heading>{title}</Heading>
      {progress && <p className="notice warn" role="alert"><Icon name="alert" />
        <span>{progress} No further writes will be sent. Undo has ended.</span></p>}
      <p className="muted">{explain[title] ?? 'Click the toolbar button to start a new review.'}</p>
    </div>
    <footer className="action-bar"><div className="actions">
      <button type="button" className="btn secondary" onClick={() => void openSettings()}>
        <Icon name="sliders" />Profile settings</button>
      <button type="button" className="btn primary" onClick={() => window.close()}>Close review</button>
    </div></footer>
  </main>);
}

// Resolve the invoked tab once, before any lock, unlock or UI work. Never
// retarget an existing review when focus changes.
const invoked = chrome.extension.getViews({ type: 'popup' }).includes(window)
  ? chrome.tabs.query({ active: true, currentWindow: true })
  : Promise.resolve([]);
// One unlocked session at a time. The newest review takes over: settings or an
// older review that held the lock stops, aborts its writes and discards its local state.
let ended: ((title: string) => void) | undefined;
let lost = false;
void navigator.locks.request('latchfill-session', { steal: true }, async () => {
  const tabs = await invoked;
  if (tabs.length !== 1 || !tabs[0]) return unavailable();
  const target = await capture(tabs[0], token);
  if (!target) return unavailable();
  if (!await connected(target, token)) return unavailable('Page changed');
  const [scan, raw] = await Promise.all([
    scanDocument(target, token),
    readVault(new AbortController().signal),
  ]);
  const initial = await resumeVault(raw);
  await new Promise<void>(finish => {
    let progress = '';
    const owner = new AbortController();
    const stop = (title = 'Review expired') => {
      if (owner.signal.aborted) return;
      owner.abort();
      void release(target, token).catch(() => undefined);
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.tabs.onRemoved.removeListener(removed);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      unavailable(title, progress);
      finish();
    };
    ended = stop;
    const check = () => {
      if (!validTarget(target, Date.now())) return stop();
      void connected(target, token).then(ok => { if (!ok) stop(); }, () => stop());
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
    const hide = () => stop();
    window.addEventListener('pagehide', hide);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    if (lost) return stop('Review closed');
    if (!validTarget(target, Date.now())) return stop();
    function lock() {
      // Invalidate pending writes immediately, before waiting for storage.
      stop('Locking vault');
      void lockAndClose(() => window.close());
    }
    root.render(<Review initial={initial} hasVault={raw !== undefined} progress={message => { progress = message; }}
      target={target} run={token} signal={owner.signal} scan={scan} lock={lock}
      cancel={() => { stop(); window.close(); }} />);
  });
}).catch((error: unknown) => {
  lost = error instanceof DOMException && error.name === 'AbortError';
  if (ended) ended(lost ? 'Review closed' : 'Review expired');
  else unavailable(lost ? 'Review closed' : undefined);
});
