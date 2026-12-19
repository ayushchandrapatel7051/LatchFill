import { useState } from 'react';
import { practice } from '../../../fixtures/profile';
import type { Snapshot } from '../../../packages/contracts/fields';
import { decide, initiallySelected } from '../../../packages/matcher';

export function Review({ origin, scan, cancel }: {
  origin: string;
  scan: Snapshot;
  cancel: () => void;
}) {
  const profile = import.meta.env.MODE === 'fixture' && origin === 'https://placement.example'
    ? practice : { id: 'empty', title: 'Empty temporary profile', results: [] };
  const rows = scan.fields.map(field => ({ ...decide(field, profile), label: field.label }));
  const [selected, select] = useState(() => rows.filter(initiallySelected).slice(0, 50).map(r => r.handle));
  const [masked, mask] = useState(false);
  return <main className="review">
    <header><strong>LatchFill</strong><span>{profile.title}</span></header>
    <h1>Review answers</h1>
    <p className="destination" dir="ltr">{origin}</p>
    <p>{scan.fields.length} eligible · {scan.protectedCount} protected · {scan.skipped} skipped</p>
    {scan.truncated && <p>Only part of this page was scanned.</p>}
    {scan.protectedCount > 0 && <p>Protected fields such as verification codes stay blank.</p>}
    <label><input type="checkbox" checked={masked} onChange={e => mask(e.target.checked)} /> Hide answers</label>
    <ul>{rows.map(row => <li key={row.handle}>
      <label>
        <input type="checkbox" checked={selected.includes(row.handle)}
          disabled={!row.value || (!selected.includes(row.handle) && selected.length >= 50)}
          onChange={e => select(e.target.checked ? [...selected, row.handle] : selected.filter(id => id !== row.handle))} />
        <bdi>{row.label}</bdi>
      </label>
      <span className="state">{row.state}</span>
      {row.value && <div className="answer">{masked ? '••••••' : row.value}</div>}
      <small>{row.reason}</small>
    </li>)}</ul>
    <p role="status">{selected.length} selected</p>
    <aside>The site can read inserted answers immediately, before you submit.</aside>
    <button type="button" onClick={cancel}>Cancel</button>
  </main>;
}
