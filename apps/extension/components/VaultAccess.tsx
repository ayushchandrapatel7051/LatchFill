import { rememberVault } from '../session';
import { useRef, useState } from 'react';
import type { Profile } from '../../../packages/contracts';
import { create, unlock, type Unlocked } from '../../../packages/vault/codec';
import { commit, readVault } from '../../../packages/vault/repository';
import { Icon } from './Icon';

export function VaultAccess({ draft, extra, signal, accept, cancel }: {
  draft?: Profile | undefined;
  /** Further new profiles to save with the draft, from local sample builds. */
  extra?: readonly Profile[] | undefined;
  signal: AbortSignal;
  accept: (vault: Unlocked) => void;
  cancel: () => void;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState('');
  async function submit(form: HTMLFormElement) {
    if (pending.current || signal.aborted) return;
    const fields = new FormData(form);
    const phrase = String(fields.get('phrase'));
    form.reset();
    if (draft && (phrase !== fields.get('confirm') || phrase.length < 12)) {
      warn('Enter the same passphrase twice, using at least 12 characters.');
      return;
    }
    pending.current = true;
    setBusy(true);
    warn('');
    const bytes = new Uint8Array(32);
    let current: Unlocked | undefined;
    try {
      const raw = await readVault(signal);
      if (draft) {
        if (raw !== undefined) {
          warn('A vault already exists. Your saved details were left untouched.');
          return;
        }
        current = await create({ schemaVersion: 1, profiles: [draft, ...extra ?? []] }, phrase, bytes);
        await commit(undefined, current.envelope, signal);
      } else {
        if (raw === undefined) {
          warn('No saved profile yet. Start with Quick setup.');
          return;
        }
        current = await unlock(raw, phrase, bytes);
      }
      try {
        await rememberVault(bytes, signal);
      } catch {
        warn(draft ? 'Vault saved. Reopen LatchFill to unlock it.' : 'Could not start the browser session. Try again.');
        return;
      }
      if (!signal.aborted) accept(current);
    } catch {
      warn(draft ? 'Could not save. Check your vault before retrying.' :
        'Could not open the vault. Check the passphrase and try again.');
    } finally {
      bytes.fill(0);
      pending.current = false;
      setBusy(false);
    }
  }
  return <section className="vault-access">
    <div className="hero-icon"><Icon name={draft ? 'shield' : 'lock'} /></div>
    <h2>{draft ? 'Create a local vault' : 'Unlock your vault'}</h2>
    <p className="muted">{draft ? 'Choose a unique passphrase of at least 12 characters. Losing it can make your profile inaccessible.' : 'Your saved answers stay encrypted between sessions.'}</p>
    <p className="muted">Anyone using this browser can view saved profiles until you quit the browser or choose Lock now.</p>
    <form className="stack" autoComplete="off" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget); }}>
      <label className="field"><span>Passphrase</span><input type="password" name="phrase" autoComplete="off" maxLength={4096} required /></label>
      {draft && <label className="field"><span>Confirm passphrase</span><input type="password" name="confirm" autoComplete="off" required /></label>}
      <button type="submit" className="btn primary block" disabled={busy}>{draft ? 'Create vault' : 'Unlock'}</button>
      <button type="button" className="btn text" disabled={busy} onClick={cancel}>Back</button>
    </form>
    <p className="form-status" role="status">{busy ? 'Checking vault…' : error}</p>
  </section>;
}
