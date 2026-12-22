// Synthetic evaluation. Turns the frozen forms in fixtures/evaluation into
// pages, runs them through the benchmark (real scanner, matcher, writes and
// undo) and prints the counts. The answers were written before the first run.
// One automated author wrote both the forms and the answers, so this is not an
// independently labelled or human evaluation.
//
//   CHROMIUM_PATH=/usr/bin/brave-browser pnpm eval          summary and every miss
//   CHROMIUM_PATH=/usr/bin/brave-browser pnpm eval out.json also save each control
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder = 'fixtures/evaluation/';
const raw = await readFile(folder + 'forms.txt', 'utf8');
const profilesFile = folder + 'profiles.ts';
const digest = createHash('sha256').update(raw).update(await readFile(profilesFile)).digest('hex');
assert.equal(digest, (await readFile(folder + 'evaluation.sha256', 'utf8')).trim(), 'The frozen evaluation changed');
const { benchProfiles } = await import('../../' + profilesFile);

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function answer(profile, key) {
  const { details: d = {}, modules: m = {}, results } = profile;
  const grade = /^(cgpa|sgpa)(\d)$/.exec(key);
  if (grade) return results.find(r => r.metric === grade[1].toUpperCase() && r.semester === Number(grade[2]))?.value ?? '';
  const module = { city: 'Address', employer: 'Employment', institution: 'Education', department: 'Teaching', research: 'Research',
    portfolio: 'Social', skills: 'Skills', project: 'Projects' }[key];
  return (key === '-' ? '' : module ? m[module] : profile[key] ?? d[key]) ?? '';
}
const tokens = { fullName: 'name', givenName: 'given-name', familyName: 'family-name', personalEmail: 'email', workEmail: 'email', phone: 'tel',
  street: 'address-line1', street2: 'address-line2', city: 'address-level2', state: 'address-level1', postalCode: 'postal-code',
  employer: 'organization', workTitle: 'organization-title' };

const families = raw.split(/^@/m).slice(1).map(block => {
  const [head, ...lines] = block.trim().split('\n');
  const [id, person, layout, flags, title] = head.split('|').map(s => s.trim());
  return { id, person, layout, flags, title, lines };
});
assert.equal(new Set(families.map(f => f.id)).size, families.length);

function page({ id, person, layout, flags, title, lines }) {
  const profile = benchProfiles[person];
  assert.ok(profile, id + ': unknown person ' + person);
  let n = 0, open = false, rows = false;
  const body = [];
  const table = on => { if (layout === 'table' && rows !== on) { body.push(on ? '<table>' : '</table>'); rows = on; } };
  for (const line of lines) {
    if (line.startsWith('# ')) { table(false); body.push(`<h2>${escape(line.slice(2))}</h2>`); continue; }
    if (line.startsWith('* ')) { table(false); body.push(`<div style="font-weight:700">${escape(line.slice(2))}</div>`); continue; }
    if (line.startsWith('! ')) { table(false); body.push(`<button type="submit">${escape(line.slice(2))}</button>`); continue; }
    if (line.startsWith('[')) {
      table(false);
      body.push((open ? '</fieldset>' : '') + `<fieldset><legend>${escape(line.slice(1, -1))}</legend>`);
      open = true;
      continue;
    }
    const [label, key, extra = ''] = line.split('|').map(s => s.trim());
    const options = Object.fromEntries(extra.split('; ').filter(Boolean).map(pair => pair.split(/=(.*)/s)));
    const type = options.type ?? (/email/i.test(label) && !/username/i.test(label) ? 'email' : key === 'phone' || /phone|mobile/i.test(label) ? 'tel' : key === 'birthDate' ? 'date' : 'text');
    const value = answer(profile, key);
    const field = 'f' + ++n;
    const attributes = `id="${field}" name="${field}" data-expect="${escape(value)}"` +
      (options.ph ? ` placeholder="${escape(options.ph)}"` : '') +
      (flags.includes('ac') && tokens[key] ? ` autocomplete="${tokens[key]}"` : '');
    const control = options.opts ? `<select ${attributes}><option value="">Select</option>${options.opts.split(';').map(o => `<option>${escape(o)}</option>`).join('')}</select>` :
      type === 'textarea' ? `<textarea ${attributes}></textarea>` : `<input type="${type}" ${attributes}>`;
    table(true);
    body.push(layout === 'wrap' ? `<p><label>${escape(label)} ${control}</label></p>` :
      layout === 'table' ? `<tr><td><label for="${field}">${escape(label)}</label></td><td>${control}</td></tr>` :
      layout === 'grid' ? `<div class="row"><label for="${field}">${escape(label)}</label>${control}</div>` :
      `<p><label for="${field}">${escape(label)}</label> ${control}</p>`);
  }
  table(false);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="bench-profile" content="${person}"><title>${escape(title)}</title>
<style>body{font:16px sans-serif;margin:24px}.row{display:grid;gap:4px;margin:8px 0;max-width:360px}</style></head>
<body><h1>${escape(title)}</h1><form>${body.join('\n')}${open ? '</fieldset>' : ''}</form></body></html>`;
}

const work = await mkdtemp(join(tmpdir(), 'latchfill-eval-'));
try {
  await Promise.all(families.map(family => writeFile(join(work, family.id + '.html'), page(family))));
  const output = join(work, 'results.json');
  const run = spawn(process.execPath, ['--no-warnings', 'tests/bench/run.mjs', '--pages', work, '--profiles', profilesFile, '--json', output],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  let errors = '';
  run.stderr.on('data', data => { errors += data; });
  await new Promise(done => run.on('close', done));
  // The benchmark exits with 1 for any extra offer. The counts below decide.
  const pages = JSON.parse(await readFile(output, 'utf8').catch(() => { throw Error(errors || 'The benchmark did not finish'); }));
  assert.equal(pages.length, families.length);
  assert.ok(!/taller than the viewport/.test(errors), errors);
  const controls = pages.flatMap(p => p.controls.map(c => ({ ...c, page: p.page.replace('.html', '') })));
  const count = (...results) => controls.filter(c => results.includes(c.result)).length;
  const answerable = controls.filter(c => c.expect);
  const leave = controls.filter(c => !c.expect);
  const ready = controls.filter(c => c.state === 'ready' && c.offered !== undefined);
  const wrongReady = count('wrong-ready', 'unsafe-ready');
  const undone = controls.filter(c => c.undo);
  const summary = {
    families: families.length, people: new Set(families.map(f => f.person)).size, controls: controls.length,
    answerable: answerable.length, leaveAlone: leave.length,
    preChecked: ready.length, preCheckedWrong: wrongReady,
    precision: ready.length ? +(100 * (ready.length - wrongReady) / ready.length).toFixed(1) : null,
    coverage: +(100 * count('auto') / answerable.length).toFixed(1),
    confirmedCorrect: count('confirm'), wrongUnchecked: count('wrong-offer'), missed: count('missed'),
    writeFailed: count('write-failed', 'uncertain'), extraUncheckedOffers: count('unsafe-offer'), changedWithoutApproval: count('changed'),
    verifiedWrites: undone.length, restored: undone.filter(c => c.undone).length,
  };
  console.log(JSON.stringify(summary, null, 1));
  for (const kind of ['wrong-ready', 'unsafe-ready', 'wrong-offer', 'write-failed', 'uncertain', 'missed', 'unsafe-offer', 'changed']) {
    const rows = controls.filter(c => c.result === kind);
    if (rows.length) console.log(`\n${kind} (${rows.length})`);
    for (const c of rows) console.log(`  ${c.page} · ${c.name} · ${c.state}: ${c.reason}${c.offered ? ' · offered ' + JSON.stringify(c.offered) : ''}`);
  }
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({ digest, summary, pages }, null, 1));
  if (wrongReady || count('changed') || summary.restored !== summary.verifiedWrites) process.exitCode = 1;
} finally { await rm(work, { recursive: true, force: true }); }
