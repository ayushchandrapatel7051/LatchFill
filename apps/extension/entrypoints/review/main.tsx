import { lockAndClose, resumeVault, openSettings } from '../../session';
import { readVault } from '../../../../packages/vault/repository';
import { Heading } from '../../components/Heading';
import { release } from '../../../../packages/adapter/execute';
import { Review } from '../../components/Review';
import { scanDocument } from '../../../../packages/adapter/scan';
import { createRoot } from 'react-dom/client';
import { capture, connected } from '../../../../packages/adapter/target';
import { offerLife, panelLife, validTarget } from '../../../../packages/contracts/target';
import { Icon } from '../../components/Icon';
import '../style.css';
import './popup.css';

const root = createRoot(document.getElementById('root')!);

// The popup reopens this page as a side panel for one tab. Opened any other
// way, for example as a tab of its own, the address alone connects nothing.
const wanted = /^\?panel=(\d{1,15})&/.exec(location.search)?.[1];
const beside = wanted === undefined ? undefined : Number(wanted);
if (beside !== undefined) document.documentElement.classList.add('panel');

const explain: Record<string, string> = beside === undefined ? {
  'No form connected': 'Open a supported HTTPS page and click the toolbar button again.',
  'Review closed': 'LatchFill was opened from another tab or from settings, so this review stopped. Click the toolbar button to start again.',
} : {
  'No form connected': 'Wait for the page to finish loading, then scan again. If this tab moved to another site, click the toolbar button there.',
  'Review closed': 'LatchFill was opened somewhere else, so this review stopped. Scan again to continue here.',
};
const otherwise = beside === undefined ? 'Click the toolbar button to start a new review.' :
  'The page changed or the time ran out. Scan again to start a new review.';

function leave() {
  if (beside === undefined) window.close();
  // Turning the panel off for this tab closes it.
  else void chrome.sidePanel.setOptions({ tabId: beside, enabled: false });
}

function unavailable(title = 'No form connected', progress = '') {
  root.render(<main className="app popup">
    <header className="app-bar"><span className="brand"><Icon name="logo" />LatchFill</span></header>
    <div className="scroll center">
      <div className="hero-icon muted-icon"><Icon name={title === 'No form connected' ? 'globe' : 'lock'} /></div>
      <Heading>{title}</Heading>
      {progress && <p className="notice warn" role="alert"><Icon name="alert" />
        <span>{progress} No further writes will be sent. Undo has ended.</span></p>}
      <p className="muted">{explain[title] ?? otherwise}</p>
    </div>
    <footer className="action-bar"><div className="actions">
      <button type="button" className="btn secondary" onClick={() => void openSettings()}>
        <Icon name="sliders" />Profile settings</button>
      {beside === undefined ? <button type="button" className="btn primary" onClick={leave}>Close review</button> :
        <button type="button" className="btn primary" onClick={() => start()}><Icon name="again" />Scan again</button>}
    </div></footer>
  </main>);
}

/** Resolves the invoked tab, or the panel's own tab, and never any other. */
async function invoked() {
  if (beside === undefined) {
    return chrome.extension.getViews({ type: 'popup' }).includes(window) ? chrome.tabs.query({ active: true, currentWindow: true }) : [];
  }
  return await chrome.tabs.getCurrent() ? [] : [await chrome.tabs.get(beside)];
}

let latest = '';
function start() {
  const token = latest = crypto.randomUUID().replaceAll('-', '');
  // Resolve the tab once, before any lock, unlock or UI work. Never retarget
  // an existing review when focus changes.
  const resolved = invoked();
  // One unlocked session at a time. The newest review takes over: settings or an
  // older review that held the lock stops, aborts its writes and discards its local state.
  let ended: ((title: string) => void) | undefined;
  let lost = false;
  void navigator.locks.request('latchfill-session', { steal: true }, async () => {
    const tabs = await resolved;
    if (tabs.length !== 1 || !tabs[0]) return unavailable();
    const target = await capture(tabs[0], token, beside === undefined ? offerLife : panelLife);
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
        void lockAndClose(leave);
      }
      root.render(<Review key={token} initial={initial} hasVault={raw !== undefined} progress={message => { progress = message; }}
        target={target} run={token} signal={owner.signal} scan={scan} lock={lock}
        cancel={() => { stop(); leave(); }}
        expand={beside === undefined && 'open' in (chrome.sidePanel ?? {}) ? () => expand(target.tabId) : undefined}
        again={beside === undefined ? undefined : () => { stop(); start(); }} />);
    });
  }).catch((error: unknown) => {
    // A newer run in this page already shows its own result.
    if (latest !== token) return;
    lost = error instanceof DOMException && error.name === 'AbortError';
    if (ended) ended(lost ? 'Review closed' : 'Review expired');
    else unavailable(lost ? 'Review closed' : undefined);
  });
}

/** Must run directly in the click: Chrome opens a side panel only for a user gesture. */
function expand(tabId: number) {
  // A new address each time makes an open panel for this tab start over.
  void chrome.sidePanel.setOptions({ tabId, enabled: true, path: 'review.html?panel=' + tabId + '&at=' + Date.now() });
  chrome.sidePanel.open({ tabId }).then(() => window.close(), () => window.alert('Could not open the side panel. Continue here instead.'));
}

start();
