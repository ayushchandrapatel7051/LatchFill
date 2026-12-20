import { validEntry, type EntryFormat } from '../../../packages/matcher';
import { Heading } from './Heading';
import { useRef, useState } from 'react';
import type { Profile } from '../../../packages/contracts';
import type { Field } from '../../../packages/contracts/fields';
import { safeLabel } from '../../../packages/profiles/setup';
import { Icon } from './Icon';

export function Answer({ field, profile, origin, stage, persist, close, entry }: {
  field: Field;
  entry: EntryFormat | undefined;
  profile: Profile;
  origin: string;
  stage: (value: string, reason: string) => void;
  persist: ((draft: Profile) => Promise<void>) | undefined;
  close: () => void;
}) {
  const [id, choose] = useState('');
  const [remember, learn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState('');
  const pending = useRef(false);
  const fact = profile.custom?.find(c => c.id === id);
  const [label, rename] = useState('');
  const [answer, change] = useState('');
  const value = fact?.value ?? answer;
  const valid = validEntry(entry ?? 'text', value, field.maxLength);
  const fingerprint = field.fingerprint;
  async function save() {
    if (!persist || pending.current || !valid) return;
    if (!fact && (!safeLabel(label) || !label.trim())) {
      warn('Choose a non-sensitive label for the saved detail.');
      return;
    }
    const custom = fact ?? { id: crypto.randomUUID(), label: label.trim(), value };
    const draft = { ...profile, custom: fact ? profile.custom! : [...profile.custom ?? [], custom] };
    if (remember && fingerprint) {
      const others = (profile.bindings ?? []).filter(b => b.origin !== origin || b.fingerprint !== fingerprint);
      draft.bindings = [...others, { adapter: 1, fingerprint, origin, customId: custom.id,
        created: new Date().toISOString().slice(0, 10) }];
    }
    pending.current = true;
    setBusy(true);
    try {
      await persist(draft);
      stage(value, 'Saved detail · ' + custom.label);
    } catch {
      warn('Could not save. Check for a duplicate label or a changed vault.');
    } finally { pending.current = false; setBusy(false); }
  }
  return <section className="screen" onKeyDown={e => {
    if (e.key === 'Escape' && !busy) close();
  }}>
    <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>
    <Heading><bdi>{field.label}</bdi></Heading>
    <p className="muted">Review your answer before filling. Nothing is sent to the site here.</p>
    <fieldset className="card" disabled={busy}>
      <legend>Answer source</legend>
      {!entry && <label className="field"><span>Choose detail</span>
        <select value={id} onChange={e => choose(e.target.value)}>
          <option value="">New answer</option>
          {profile.custom?.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>}
      <label className="field"><span>{entry === 'countryCode' ? 'Two-letter country code' :
        entry === 'email' ? 'Email address' : 'Answer'}</span><input autoComplete="off"
        type={entry === 'email' ? 'email' : 'text'} maxLength={entry === 'countryCode' ? 2 : 1024} readOnly={!!fact}
        value={value} onChange={e => change(entry === 'countryCode' ? e.target.value.toUpperCase() : e.target.value)} /></label>
      {value && !valid && <p role="alert" className="error">Check the format and length of this answer.</p>}
      <div className="actions wrap">
        <button type="button" className="btn primary" disabled={!valid || remember} onClick={() => stage(value, 'This review only')}>Fill once</button>
        <button type="button" className="btn outlined" onClick={() => stage('', 'Skipped by you.')}>Skip</button>
      </div>
      {persist && <div className="save-block">
        {!fact && <label className="field"><span>Saved detail label</span><input autoComplete="off" maxLength={80}
          value={label} onChange={e => rename(e.target.value)} /></label>}
        {fingerprint && <label className="inline-check"><input type="checkbox" className="check" checked={remember}
          onChange={e => learn(e.target.checked)} />Remember this field on this form</label>}
        {remember && <p className="muted">This replaces any previous link for this field. Future suggestions start unchecked.</p>}
        <button type="button" className="btn tonal" onClick={save} disabled={!valid || (!fact && !label.trim())}>Save and use</button>
      </div>}
    </fieldset>
    <button type="button" className="btn text" onClick={close}>Back</button>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
