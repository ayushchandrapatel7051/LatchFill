import { tokenPattern, validTarget, type Target } from '../../../packages/contracts/target';

const prefix = 'offer:';

// Serialize across worker restarts and tabs, including rejected claims.
export function exchange(token: string, offer?: Target) {
  return navigator.locks.request('latchfill-offers', async () => {
    const storage = chrome.storage.session;
    await storage.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    const entries = await storage.get(null);
    const now = Date.now();
    const pending: [string, Target][] = [];
    const remove: string[] = [];
    let claimed: Target | undefined;
    for (const [key, value] of Object.entries(entries)) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      if (!tokenPattern.test(id) || !validTarget(value, now)) remove.push(key);
      else if (id === token) {
        remove.push(key);
        claimed = value;
      } else pending.push([key, value]);
    }
    pending.sort((a, b) => b[1].createdAt - a[1].createdAt);
    remove.push(...pending.slice(offer ? 7 : 8).map(([key]) => key));
    if (remove.length) await storage.remove(remove);
    if (offer) {
      if (!tokenPattern.test(token) || !validTarget(offer, Date.now())) throw Error();
      await storage.set({ [prefix + token]: offer });
    }
    return claimed;
  });
}
