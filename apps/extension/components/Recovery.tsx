import { useRef, useState } from 'react';
import { maxBackup, rotate, unlock, type Envelope } from '../../../packages/vault/codec';
import { commit, readVault, reset } from '../../../packages/vault/repository';

export function Recovery({ signal, close }: { signal: AbortSignal; close: () => void }) {
  const [message, show] = useState('');
  const [verified, offer] = useState<Envelope>();
  const [resetting, confirm] = useState<string>();
  const pending = useRef(false);
  const [busy, disable] = useState(false);
  async function perform(action: () => Promise<string>) {
    if (pending.current || signal.aborted) return;
    pending.current = true;
    disable(true);
    show('Checking…');
    try {
      const result = await action();
      if (!signal.aborted) show(result);
    } catch {
      show('Could not complete the operation. Check the file, passphrase and current vault.');
    } finally {
      pending.current = false;
      disable(false);
    }
  }
  async function existing() {
    const raw = await readVault(signal);
    if (raw === undefined) throw Error();
    return raw;
  }
  async function download() {
    const raw = await existing();
    signal.throwIfAborted();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    link.download = 'latchfill-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    return 'Backup download requested. Verify the file before relying on it.';
  }
  async function verify(form: HTMLFormElement) {
    const data = new FormData(form);
    const file = data.get('backup');
    const phrase = String(data.get('phrase'));
    form.reset();
    offer(undefined);
    if (!(file instanceof File) || file.size > maxBackup) throw Error();
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    const checked = await unlock(text, phrase);
    signal.throwIfAborted();
    const empty = await readVault(signal) === undefined;
    if (empty) offer(checked.envelope);
    return 'Backup verified · Revision ' + checked.envelope.revision + ' · Profiles ' +
      checked.data.profiles.length + (empty ? '. Ready to restore.' : '. Restore requires an empty vault.');
  }
  async function change(form: HTMLFormElement) {
    const data = new FormData(form);
    form.reset();
    const phrase = String(data.get('current'));
    const next = String(data.get('next'));
    if (next.length < 12 || next !== data.get('confirm') || next === phrase) {
      return 'Enter a different passphrase of at least 12 characters and confirm it.';
    }
    const raw = await existing();
    const rotated = await rotate(raw, phrase, next);
    await commit(JSON.parse(raw), rotated.envelope, signal);
    return 'Passphrase changed. Create a new backup.';
  }
  return <section>
    <h2>Backup and recovery</h2>
    <p>Use fictional data only. Older backups still require their original passphrase.</p>
    <button type="button" onClick={close}>Lock now</button>
    <p role="status">{message}</p>
    <fieldset disabled={busy}>
      <legend>Encrypted backup</legend>
      <button type="button" onClick={() => void perform(download)}>Download backup</button>
      <form autoComplete="off" onChange={() => offer(undefined)} onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        void perform(() => verify(form));
      }}>
        <label>Backup file<input type="file" name="backup" required /></label>
        <label>Backup passphrase<input type="password" name="phrase" required /></label>
        <button type="submit">Verify backup</button>
      </form>
      {verified && <button type="button" onClick={() => void perform(async () => {
        await commit(undefined, verified, signal);
        offer(undefined);
        return 'Backup restored. Unlock from a new review.';
      })}>Restore verified backup</button>}
    </fieldset>
    <fieldset disabled={busy}>
      <legend>Change passphrase</legend>
      <form autoComplete="off" onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        void perform(() => change(form));
      }}>
        <label>Current passphrase<input type="password" name="current" required /></label>
        <label>New passphrase<input type="password" name="next" required /></label>
        <label>Confirm new passphrase<input type="password" name="confirm" required /></label>
        <button type="submit">Change passphrase</button>
      </form>
    </fieldset>
    <fieldset disabled={busy}>
      <legend>Local reset</legend>
      <p>Download a backup first. Reset erases all local profiles. Exported files and answers already sent to sites remain.</p>
      {resetting === undefined ? <button type="button" onClick={() => void perform(async () => {
        confirm(await existing());
        return 'Confirm below to erase this vault.';
      })}>Reset vault</button> : <form onSubmit={e => {
        e.preventDefault();
        const typed = String(new FormData(e.currentTarget).get('typed'));
        void perform(async () => {
          await reset(resetting, typed, signal);
          confirm(undefined);
          return 'Local vault erased.';
        });
      }}>
        <button type="submit" disabled hidden>Reset requires explicit confirmation</button>
        <label>Type RESET<input autoComplete="off" name="typed" required pattern="RESET" /></label>
        <button type="submit">Erase local vault</button>
        <button type="button" onClick={() => { confirm(undefined); show('Reset cancelled.'); }}>Cancel reset</button>
      </form>}
    </fieldset>
  </section>;
}
