import { offerLife, secureOrigin, validTarget, type Target } from '../contracts/target';

export type Operation =
  | { op: 'undo'; handle: string; deadline: number }
  | { op: 'apply'; handle: string; value: string; deadline: number };
export type Outcome = 'restored' | 'verified' | 'skipped' | 'uncertain' | 'expired';
type Binding = {
  active: () => boolean;
  clear: () => void;
  signal: AbortSignal;
  attempted?: boolean;
  execute?: (command: Operation) => Promise<Outcome>;
};
export type BoundWindow = Window & { latchTargets?: Map<string, Binding> };

// This function runs without module scope in the isolated world.
function bind(origin: string, token: string, deadline: number, invokedUrl: string) {
  if (window !== top || location.href !== invokedUrl || location.protocol !== 'https:' || location.origin !== origin ||
      Date.now() >= deadline || ('prerendering' in document && document.prerendering)) return false;
  const host = window as BoundWindow;
  const targets = host.latchTargets ??= new Map();
  const href = location.href;
  const controller = new AbortController();
  function clear() {
    controller.abort();
    targets.delete(token);
  }
  for (const event of ['pagehide', 'popstate', 'hashchange']) {
    window.addEventListener(event, clear, { signal: controller.signal });
  }
  (window as Window & { navigation?: EventTarget }).navigation?.addEventListener('navigate', clear, { signal: controller.signal });
  setTimeout(clear, deadline - Date.now());
  targets.set(token, {
    active: () => !controller.signal.aborted && href === location.href && Date.now() < deadline,
    clear, signal: controller.signal,
  });
  return true;
}

export async function capture(tab: chrome.tabs.Tab, token: string, life = offerLife) {
  const origin = secureOrigin(tab.url);
  if (!tab.url || !origin || tab.incognito || tab.id === undefined || tab.pendingUrl) return;
  const createdAt = Date.now();
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [0] }, world: 'ISOLATED',
    func: bind, args: [origin, token, createdAt + life, tab.url],
  });
  const [probe] = results;
  if (results.length !== 1 || probe?.frameId !== 0 || probe.result !== true) return;
  const target = { tabId: tab.id, origin, documentId: probe.documentId, createdAt, expiresAt: createdAt + life };
  if (validTarget(target, Date.now())) return target;
}

export async function connected(target: Target, token: string) {
  if (!validTarget(target, Date.now())) return false;
  const results = await chrome.scripting.executeScript({
    target: { tabId: target.tabId, documentIds: [target.documentId] }, world: 'ISOLATED',
    func: (origin: string, id: string) => window === top && location.origin === origin &&
      (window as BoundWindow).latchTargets?.get(id)?.active() === true,
    args: [target.origin, token],
  });
  const [result] = results;
  return results.length === 1 && result?.documentId === target.documentId &&
    result.frameId === 0 && result.result === true && validTarget(target, Date.now());
}
