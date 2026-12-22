import { longest, validEntry, type EntryFormat } from '../../../packages/matcher';
import { Heading } from './Heading';
import { useRef, useState } from 'react';
import type { Profile, Slot } from '../../../packages/contracts';
import type { Field } from '../../../packages/contracts/fields';
import { answersFor, customFor } from '../../../packages/matcher/saved';
import { slotLabel, slotValue, withSlot } from '../../../packages/profiles/slots';
import { protectedText, safeLabel } from '../../../packages/profiles/setup';
import { Icon } from './Icon';

export function Answer({ field, profile, origin, stage, persist, close, entry, slot, start }: {
  field: Field;
  entry: EntryFormat | undefined;
  /** Where the profile keeps the answer to this question, when it has a place for it. */
  slot: Slot | undefined;
  /** The suggested answer to edit, left out while answers are hidden. */
  start: string;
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
  const code = entry === 'countryCode';
  const facts = code ? [] : profile.custom ?? [];
  const fact = facts.find(c => c.id === id);
  // The form's own wording is a good label unless it is long, sensitive or taken.
  const wording = field.label.replace(/[\s*:?]+$/, '');
  // Large boxes save a long answer to a question; other fields save a short detail.
  const long = field.kind === 'textarea' && !slot;
  const allowed = (text: string) => long ? !!text.trim() && !protectedText(text) : safeLabel(text);
  const [label, rename] = useState(allowed(wording) && !facts.some(c => c.label.toLowerCase() === wording.toLowerCase()) ? wording : '');
  const [answer, change] = useState(start);
  const value = fact?.value ?? answer;
  const valid = validEntry(entry ?? 'text', value, field.maxLength);
  const fingerprint = field.fingerprint;
  const place = code || fact ? undefined : slot;
  // A saved detail that already answers this question is changed, not repeated.
  const known = code || fact || place ? undefined : customFor(profile, field.label);
  const [written] = known || !long || fact ? [] : answersFor(profile, field.label);
  const target = place ? slotLabel(place) : known?.label ?? written?.question;
  const existing = place ? slotValue(profile, place) : known?.value ?? written?.text;
  async function keep(draft: Profile, reason: string) {
    if (!persist || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await persist(draft);
      stage(value, reason);
    } catch {
      warn('Could not save. Check for a duplicate label or a changed vault.');
    } finally { pending.current = false; setBusy(false); }
  }
  function saveInPlace() {
    if (!valid) return;
    const draft = place ? withSlot(profile, place, value) :
      known ? { ...profile, custom: profile.custom!.map(item => item === known ? { ...item, value } : item) } :
      written && { ...profile, answers: profile.answers!.map(item => item === written ? { ...item, text: value.trim() } : item) };
    if (!draft) warn('This answer does not fit “' + target + '” in your profile. You can still fill it once.');
    else void keep(draft, 'Saved in your profile · ' + target);
  }
  function save() {
    if (!valid) return;
    if (!fact && (!allowed(label) || !label.trim())) {
      warn('Choose a non-sensitive label for the saved detail.');
      return;
    }
    if (long && !fact) {
      const answers = [...profile.answers ?? [], { id: crypto.randomUUID(), question: label.trim(), text: value.trim() }];
      void keep({ ...profile, answers }, 'Saved answer · ' + label.trim());
      return;
    }
    const custom = fact ?? { id: crypto.randomUUID(), label: label.trim(), value };
    const draft = { ...profile, custom: fact ? profile.custom! : [...profile.custom ?? [], custom] };
    if (remember && fingerprint) {
      const others = (profile.bindings ?? []).filter(b => b.origin !== origin || b.fingerprint !== fingerprint);
      draft.bindings = [...others, { adapter: 1, fingerprint, origin, customId: custom.id,
        created: new Date().toISOString().slice(0, 10) }];
    }
    void keep(draft, 'Saved detail · ' + custom.label);
  }
  const typing = { autoComplete: 'off', maxLength: code ? 2 : field.kind === 'textarea' ? longest : 1024, readOnly: !!fact, value };
  return <section className="screen" onKeyDown={e => {
    if (e.key === 'Escape' && !busy) close();
  }}>
    <p className="origin" dir="ltr"><Icon name="globe" />{origin}</p>
    <Heading><bdi>{field.label}</bdi></Heading>
    <p className="muted">Review your answer before filling. Nothing is sent to the site here.</p>
    <fieldset className="card" disabled={busy}>
      <legend>Answer source</legend>
      {(facts.length > 0 || !entry) && <label className="field"><span>Choose detail</span>
        <select value={id} onChange={e => choose(e.target.value)}>
          <option value="">New answer</option>
          {facts.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>}
      <label className="field"><span>{code ? 'Two-letter country code' : entry === 'email' ? 'Email address' : 'Answer'}</span>
        {field.kind === 'textarea' ? <textarea {...typing} rows={4} onChange={e => change(e.target.value)} /> :
          <input {...typing} type={entry === 'email' ? 'email' : 'text'}
            onChange={e => change(code ? e.target.value.toUpperCase() : e.target.value)} />}</label>
      {value && !valid && <p role="alert" className="error">Check the format and length of this answer.</p>}
      <div className="actions wrap">
        <button type="button" className="btn primary" disabled={!valid || remember} onClick={() => stage(value, 'This review only')}>Fill once</button>
        <button type="button" className="btn outlined" onClick={() => stage('', 'Skipped by you.')}>Skip</button>
      </div>
      {persist && target && value.trim() !== existing && <div className="save-block">
        <p className="muted">{existing ? <>This replaces the saved {target}{start && existing.length <= 160 && <> “<bdi>{existing}</bdi>”</>}.</> :
          <>Your profile has no {target} yet. Save this answer to use it on other forms.</>}</p>
        <button type="button" className="btn tonal" onClick={saveInPlace} disabled={!valid}>
          {existing ? 'Replace in profile and use' : 'Save to profile and use'}</button>
      </div>}
      {persist && !target && !code && <div className="save-block">
        {!fact && <label className="field"><span>{long ? 'Question for this answer' : 'Saved detail label'}</span><input autoComplete="off" maxLength={long ? 160 : 80}
          value={label} onChange={e => rename(e.target.value)} /></label>}
        {fingerprint && (!long || fact) && <label className="inline-check"><input type="checkbox" className="check" checked={remember}
          onChange={e => learn(e.target.checked)} />Remember this field on this form</label>}
        {remember && <p className="muted">This replaces any previous link for this field. Future suggestions start unchecked.</p>}
        <button type="button" className="btn tonal" onClick={save} disabled={!valid || (!fact && !label.trim())}>Save and use</button>
      </div>}
    </fieldset>
    <button type="button" className="btn text" onClick={close}>Back</button>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
