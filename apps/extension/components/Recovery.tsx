import { lockVault, rememberVault } from '../session';
import { forgetBackup, noteBackup } from '../backup';
import { useEffect, useRef, useState } from 'react';
import { maxBackup, parseEnvelope, rotate, unlock, type Envelope } from '../../../packages/vault/codec';
import { commit, readVault, reset } from '../../../packages/vault/repository';

export function Recovery({ signal, close, restored }: {
  signal: AbortSignal;
  close: () => void;
  /** Shows the restored profiles. The browser session is already unlocked. */
  restored: (notice: string) => void;
}) {
  const [message, show] = useState('');
  const [verified, setVerified] = useState<Envelope>();
  // The key derived while verifying, kept in memory only until restore so the
  // restored vault opens without asking for the same passphrase again.
  const key = useRef<Uint8Array>(undefined);
  function offer(envelope?: Envelope, bytes?: Uint8Array) {
    if (key.current !== bytes) key.current?.fill(0);
    key.current = envelope ? bytes : undefined;
    setVerified(envelope);
  }
  useEffect(() => () => { key.current?.fill(0); }, []);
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
    await noteBackup(parseEnvelope(raw)).catch(() => undefined);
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
    const bytes = new Uint8Array(32);
    try {
      const checked = await unlock(text, phrase, bytes);
      signal.throwIfAborted();
      const empty = await readVault(signal) === undefined;
      if (empty) offer(checked.envelope, bytes);
      return 'Backup verified · Revision ' + checked.envelope.revision + ' · Profiles ' +
        checked.data.profiles.length + (empty ? '. Choose Restore verified backup to load it.' :
          '. Restore requires an empty vault.');
    } finally {
      if (key.current !== bytes) bytes.fill(0);
    }
  }
  async function restore(envelope: Envelope) {
    const bytes = key.current;
    key.current = undefined;
    try {
      await lockVault();
      await commit(undefined, envelope, signal);
      await noteBackup(envelope).catch(() => undefined);
      setVerified(undefined);
      try {
        if (!bytes) throw Error();
        await rememberVault(bytes, signal);
      } catch {
        return 'Backup restored. Open Profiles and unlock it with the backup passphrase.';
      }
      if (!signal.aborted) restored('Backup restored. These are its saved profiles.');
      return 'Backup restored.';
    } finally { bytes?.fill(0); }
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
    await lockVault();
    await commit(JSON.parse(raw), rotated.envelope, signal);
    return 'Passphrase changed. Create a new backup.';
  }
  return <section className="screen recovery">
    <div className="content-head">
      <div>
        <h2 className="page-title">Vault and backup</h2>
        <p className="lede">A lost passphrase cannot be recovered. Older backups still require their original passphrase.</p>
      </div>
      <button type="button" className="btn primary" onClick={close}>Lock now</button>
    </div>
    <p className="form-status" role="status">{message}</p>
    <fieldset className="card" disabled={busy}>
      <legend>Encrypted backup</legend>
      <button type="button" className="btn tonal" onClick={() => void perform(download)}>Download backup</button>
      <form className="stack" autoComplete="off" onChange={() => offer(undefined)} onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        void perform(() => verify(form));
      }}>
        <label className="field"><span>Backup file</span><input type="file" name="backup" required /></label>
        <label className="field"><span>Backup passphrase</span><input type="password" name="phrase" required /></label>
        <div className="actions"><button type="submit" className="btn outlined">Verify backup</button></div>
      </form>
      {verified && <button type="button" className="btn primary" onClick={() => void perform(() => restore(verified))}>
        Restore verified backup</button>}
    </fieldset>
    <fieldset className="card" disabled={busy}>
      <legend>Change passphrase</legend>
      <form className="stack" autoComplete="off" onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        void perform(() => change(form));
      }}>
        <label className="field"><span>Current passphrase</span><input type="password" name="current" required /></label>
        <label className="field"><span>New passphrase</span><input type="password" name="next" required /></label>
        <label className="field"><span>Confirm new passphrase</span><input type="password" name="confirm" required /></label>
        <div className="actions"><button type="submit" className="btn outlined">Change passphrase</button></div>
      </form>
    </fieldset>
    <fieldset className="card danger-zone" disabled={busy}>
      <legend>Local reset</legend>
      <p className="muted">Download a backup first. Reset erases all local profiles. Exported files and answers already sent to sites remain.</p>
      {resetting === undefined ? <button type="button" className="btn outlined danger" onClick={() => void perform(async () => {
        confirm(await existing());
        return 'Confirm below to erase this vault.';
      })}>Reset vault</button> : <form className="stack" onSubmit={e => {
        e.preventDefault();
        const typed = String(new FormData(e.currentTarget).get('typed'));
        void perform(async () => {
          await lockVault();
          await reset(resetting, typed, signal);
          await forgetBackup().catch(() => undefined);
          confirm(undefined);
          return 'Local vault erased.';
        });
      }}>
        <button type="submit" disabled hidden>Reset requires explicit confirmation</button>
        <label className="field"><span>Type RESET</span><input autoComplete="off" name="typed" required pattern="RESET" /></label>
        <div className="actions wrap">
          <button type="submit" className="btn danger-fill">Erase local vault</button>
          <button type="button" className="btn text" onClick={() => { confirm(undefined); show('Reset cancelled.'); }}>Cancel reset</button>
        </div>
      </form>}
    </fieldset>
  </section>;
}
