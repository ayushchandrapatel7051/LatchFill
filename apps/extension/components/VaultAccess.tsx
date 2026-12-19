import { useRef, useState } from 'react';
import type { Profile } from '../../../packages/contracts';
import { create, unlock } from '../../../packages/vault/codec';
import { commit, readVault } from '../../../packages/vault/repository';

export function VaultAccess({ draft, signal, accept, cancel }: {
  draft?: Profile | undefined;
  signal: AbortSignal;
  accept: (profile: Profile) => void;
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
    try {
      const raw = await readVault(signal);
      if (draft) {
        if (raw !== undefined) {
          warn('A vault already exists. Your saved details were left untouched.');
          return;
        }
        const next = await create({ schemaVersion: 1, profiles: [draft] }, phrase);
        await commit(undefined, next.envelope, signal);
        if (!signal.aborted) accept(draft);
      } else {
        if (raw === undefined) {
          warn('No saved profile yet. Start with Quick setup.');
          return;
        }
        const { data } = await unlock(raw, phrase);
        if (data.profiles.length !== 1 || !data.profiles[0]) throw Error();
        if (!signal.aborted) accept(data.profiles[0]);
      }
    } catch {
      warn(draft ? 'Could not save. Check your vault before retrying.' :
        'Could not open the vault. Check the passphrase and try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <section>
    <h2>{draft ? 'Create a local vault' : 'Unlock your vault'}</h2>
    <p>Prototype for fictional data only. Use a unique passphrase. Losing it can make the saved profile inaccessible.</p>
    <form autoComplete="off" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget); }}>
      <label>Passphrase<input type="password" name="phrase" autoComplete="off" maxLength={4096} required /></label>
      {draft && <label>Confirm passphrase<input type="password" name="confirm" autoComplete="off" required /></label>}
      <button type="submit" disabled={busy}>{draft ? 'Create vault' : 'Unlock'}</button>
      <button type="button" disabled={busy} onClick={cancel}>Back</button>
    </form>
    <p role="status">{busy ? 'Checking vault…' : error}</p>
  </section>;
}
