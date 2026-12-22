import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../../../packages/contracts';
import { compare, readResume, withFound, type Found } from '../../../packages/profiles/resume';
import { readPdf } from '../resume';
import { Icon } from './Icon';

/** Suggests details from a resume. Only ticked ones reach the form, and saving stays a separate step. */
export function Import({ profile, use }: { profile: () => Profile; use: (next: Profile) => void }) {
  const [found, show] = useState<Found[]>([]);
  const [ticked, tick] = useState<number[]>([]);
  const [status, report] = useState('');
  const [error, warn] = useState('');
  const [busy, work] = useState(false);
  const owner = useRef<AbortController>(undefined);
  useEffect(() => () => owner.current?.abort(), []);
  const current = profile();
  async function read(file: File) {
    owner.current?.abort();
    const { signal } = owner.current = new AbortController();
    show([]);
    tick([]);
    warn('');
    work(true);
    report('Reading the PDF on this device…');
    try {
      const { lines, urls } = await readPdf(file, signal);
      if (signal.aborted) return;
      const all = readResume(lines, urls);
      const fresh = all.filter(item => !compare(profile(), item).known);
      show(fresh);
      report(fresh.length ? '' : all.length ? 'Everything found in this resume is already in the form.' :
        'No details were recognized. Fill the form below instead.');
    } catch (problem) {
      if (signal.aborted) return;
      report('');
      warn(problem instanceof Error ? problem.message : 'This PDF could not be read.');
    }
    work(false);
  }
  return <section className="card" aria-label="Import from a resume">
    <h2 className="card-title">Import from a resume <span className="optional">(optional)</span></h2>
    <p className="muted">Choose a PDF. It is read on this device and never stored or sent. You pick what to keep.</p>
    <label className="field"><span>Resume PDF</span>
      <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void read(file);
      }} /></label>
    <p className="muted" role="status" hidden={!status}>{status}</p>
    {error && <p className="error" role="alert">{error}</p>}
    {!!found.length && <>
      <p><b>{found.length} found.</b> Tick the ones that are right. You can edit them in the form before saving.</p>
      <ul className="found">{found.map((item, i) => {
        const { replaces } = compare(current, item);
        return <li key={i}><label className="inline-check">
          <input type="checkbox" className="check" checked={ticked.includes(i)}
            onChange={e => tick(e.target.checked ? [...ticked, i] : ticked.filter(n => n !== i))} />
          <span><small className="muted">{item.label}</small><bdi>{item.value}</bdi>
            {replaces && <small className="replaces">Replaces “<bdi>{replaces.length > 80 ? replaces.slice(0, 80) + '…' : replaces}</bdi>”</small>}</span>
        </label></li>;
      })}</ul>
      <div className="actions wrap">
        <button type="button" className="btn tonal" disabled={!ticked.length} onClick={() => {
          use(withFound(profile(), found.filter((_, i) => ticked.includes(i))));
          report(ticked.length + (ticked.length === 1 ? ' detail' : ' details') + ' added below. Check them, then save the profile.');
          show([]);
          tick([]);
        }}><Icon name="plus" />Add {ticked.length || ''} to the form</button>
        <button type="button" className="btn text" onClick={() => tick(ticked.length === found.length ? [] : found.map((_, i) => i))}>
          {ticked.length === found.length ? 'Clear ticks' : 'Tick all'}</button>
        <button type="button" className="btn text" onClick={() => { show([]); tick([]); report(''); }}>Discard</button>
      </div>
    </>}
  </section>;
}
