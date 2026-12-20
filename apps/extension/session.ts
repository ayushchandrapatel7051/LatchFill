import { resume } from '../../packages/vault/codec';

// Chrome's trusted-context, memory-only storage survives popup and worker
// teardown. Never put the passphrase, profiles or approvals in this slot.
const slot = 'vaultSession';

export async function hasSession() {
  return (await chrome.storage.session.getBytesInUse(slot)) > 0;
}

export function lockVault() {
  return chrome.storage.session.remove(slot);
}

export async function rememberVault(bytes: Uint8Array, signal: AbortSignal) {
  signal.throwIfAborted();
  await chrome.storage.session.set({ [slot]: Array.from(bytes) });
}

export async function resumeVault(raw: string | undefined) {
  if (raw === undefined) return;
  try {
    const stored = (await chrome.storage.session.get(slot))[slot];
    if (!Array.isArray(stored) || stored.length !== 32 ||
        !stored.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) return;
    const bytes = Uint8Array.from(stored);
    stored.fill(0);
    try {
      // Authenticate the latest committed envelope, including its ID and revision.
      return await resume(raw, bytes);
    } finally { bytes.fill(0); }
  } catch { return; }
}

export async function lockAndClose(close: () => void) {
  try {
    await lockVault();
    close();
  } catch {
    window.alert('Could not lock the vault. Quit the browser to end this session.');
  }
}

export function openSettings() {
  // An existing options tab may have yielded ownership to this popup.
  return chrome.tabs.create({ url: chrome.runtime.getURL('options.html#profiles') });
}
