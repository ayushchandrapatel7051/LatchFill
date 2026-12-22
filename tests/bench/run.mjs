// Form benchmark. Serves every page in tests/bench/pages at
// https://bench.example/<page>, runs the real scanner in an isolated world and
// the real matcher, approves every answer it offers, writes it through the real
// write path and compares each control with its data-expect attribute.
// data-expect="value" means the control should end with that value (for a
// select, the option's value). data-expect="" means leave it alone.
// data-known="reason" marks a known limitation that --strict tolerates.
// data-unchecked on a leave-alone control means an answer may be offered, but
// it must start unchecked. data-ready means the answer must start pre-checked.
// data-refuse on a leave-alone control means an answer may be offered, but the
// write path must refuse it, for example because the page's pattern rejects it.
//
//   pnpm bench                 run all pages
//   pnpm bench dob-select      run pages whose name contains "dob-select"
//   pnpm bench --strict        fail on any result that is not correct or known
//   pnpm bench --all           list every control, not only the problems
//   pnpm bench --json out.json also save the results
//   pnpm bench --compare out.json  show the change against saved results
//   pnpm bench --pages dir --profiles file.ts  run other pages with other profiles
import { register, stripTypeScriptTypes } from 'node:module';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

register('./hooks.mjs', import.meta.url);
const { decide } = await import('../../packages/matcher/index.ts');

const args = process.argv.slice(2);
const option = name => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args.splice(at, 2)[1];
};
const jsonOut = option('--json');
const compareWith = option('--compare');
const otherPages = option('--pages');
const otherProfiles = option('--profiles');
const { benchProfiles } = await import(otherProfiles ? pathToFileURL(resolve(otherProfiles)).href : './profiles.ts');
const flag = name => args.includes(name) && !!args.splice(args.indexOf(name), 1);
const verbose = flag('--all');
const strict = flag('--strict');
const filters = args;

const pagesDir = otherPages ? pathToFileURL(resolve(otherPages) + '/') : new URL('./pages/', import.meta.url);
const names = (await readdir(pagesDir)).filter(name => name.endsWith('.html') &&
  (!filters.length || filters.some(f => name.includes(f)))).sort();
if (!names.length) throw Error('No benchmark pages match ' + filters.join(' '));

// The injected scanner, plus one probe that records what it decided for each control.
const source = stripTypeScriptTypes(await readFile(new URL('../../packages/adapter/scan.ts', import.meta.url), 'utf8'));
const probe = 'const field = describe(input, crypto.randomUUID());';
let inspect = source.slice(source.indexOf('async function inspect'), source.indexOf('export async function scanDocument'));
if (!inspect.includes(probe)) throw Error('The scanner changed: update the probe in tests/bench/run.mjs');
inspect = inspect.replace(probe, probe + ' globalThis.benchSeen?.(input, field);');

const setup = `(async () => {
  ${inspect}
  const seen = new Map();
  globalThis.benchSeen = (input, field) => seen.set(input, field);
  const controller = new AbortController();
  globalThis.latchTargets = new Map([['bench', { active: () => true, clear: () => controller.abort(), signal: controller.signal }]]);
  const scan = await inspect(location.origin, 'bench');
  const controls = Array.from(document.querySelectorAll('[data-expect]'));
  globalThis.benchControls = controls;
  // A radio group is marked on its first button and holds the pressed button's value.
  globalThis.benchValue = el => el.type !== 'radio' ? el.value :
    Array.from(document.getElementsByName(el.name)).find(r => r.checked)?.value ?? '';
  const text = s => (s ?? '').replace(/\\s+/g, ' ').trim();
  return {
    scan, tall: document.documentElement.scrollHeight > innerHeight,
    controls: controls.map(el => {
      const field = seen.get(el);
      return {
        name: text(el.labels?.[0]?.innerText) || text(el.getAttribute('aria-label')) || text(el.getAttribute('placeholder')) || el.id || el.name,
        id: el.id || el.name || el.tagName.toLowerCase(), expect: el.dataset.expect, known: el.dataset.known,
        refuse: el.hasAttribute('data-refuse'), unchecked: el.hasAttribute('data-unchecked'), ready: el.hasAttribute('data-ready'), initial: globalThis.benchValue(el), radio: el.type === 'radio',
        status: field === 'protected' ? 'protected' : field ? 'field' : 'skipped',
        handle: field && field !== 'protected' ? field.handle : null,
      };
    }),
  };
})()`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH, channel: 'chromium',
  args: ['--host-resolver-rules=MAP * ~NOTFOUND'],
});
const results = [];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 3200 } });
  await context.route(/.*/, async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bench.example') return route.abort();
    const file = url.pathname.slice(1);
    if (!/^[a-z0-9-]+\.(html|js)$/.test(file)) return route.abort();
    const body = await readFile(new URL(file, pagesDir), 'utf8').catch(() => null);
    if (body === null) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: file.endsWith('.js') ? 'text/javascript' : 'text/html', body });
  });

  // A few pages at a time. Each has its own document, scan and writes.
  async function runPage(name) {
    const page = await context.newPage();
    await page.goto('https://bench.example/' + name);
    const profileKey = await page.getAttribute('meta[name=bench-profile]', 'content');
    const profile = benchProfiles[profileKey ?? ''];
    if (!profile) throw Error(name + ': unknown bench-profile ' + profileKey);

    const cdp = await context.newCDPSession(page);
    const { frameTree } = await cdp.send('Page.getFrameTree');
    const { executionContextId } = await cdp.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'latchfill-bench' });
    const evaluate = async expression => {
      const { result, exceptionDetails } = await cdp.send('Runtime.evaluate',
        { expression, contextId: executionContextId, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw Error(name + ': ' + (exceptionDetails.exception?.description ?? exceptionDetails.text));
      return result.value;
    };

    const { scan, tall, controls } = await evaluate(setup);
    if (!scan) throw Error(name + ': the scanner returned nothing');
    if (tall) console.warn(`! ${name} is taller than the viewport; fields below it are skipped`);
    const fields = new Map(scan.fields.map(field => [field.handle, field]));

    for (const control of controls) {
      const field = control.handle && fields.get(control.handle);
      const decision = field ? decide(field, profile) : undefined;
      control.state = decision?.state ?? control.status;
      control.reason = decision?.reason ?? (control.status === 'protected' ? 'Protected by the scanner.' : 'Not scanned.');
      // What the review offers: one value, or a choice of saved answers.
      let offer;
      if (decision?.value !== undefined && decision.state !== 'skip') offer = { value: decision.optionId ?? decision.value, shown: decision.value };
      else if (decision?.alternatives?.length) {
        const pick = decision.alternatives.find(a => a.value === control.expect) ?? decision.alternatives[0];
        offer = { value: pick.value, shown: pick.value, choice: true };
      }
      control.offered = offer?.shown;
      control.choice = !!offer?.choice;
      if (!offer || (control.expect === '' && !control.refuse)) continue;
      const command = { op: 'apply', handle: control.handle, value: offer.value, deadline: Date.now() + 20_000 };
      control.outcome = await evaluate(`globalThis.latchTargets.get('bench').execute(${JSON.stringify(command)})`);
    }
    await page.evaluate(() => document.dispatchEvent(new Event('bench:rerender')));
    const finals = await evaluate('globalThis.benchControls.map(globalThis.benchValue)');
    controls.forEach((control, i) => {
      control.final = finals[i];
      control.result = grade(control);
    });
    // Undo every verified write: each control must return to its starting value.
    for (const control of controls) {
      if (control.outcome !== 'verified' || control.radio) continue; // Pressed buttons stay pressed.
      const command = { op: 'undo', handle: control.handle, deadline: Date.now() + 20_000 };
      control.undo = await evaluate(`globalThis.latchTargets.get('bench').execute(${JSON.stringify(command)})`);
    }
    const undone = await evaluate('globalThis.benchControls.map(globalThis.benchValue)');
    controls.forEach((control, i) => {
      if (control.undo) control.undone = control.undo === 'restored' && undone[i] === control.initial;
    });
    results.push({ page: name, controls });
    await page.close();
  }
  const queue = [...names];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) await runPage(name);
  }));
  results.sort((a, b) => names.indexOf(a.page) - names.indexOf(b.page));
} finally {
  await browser.close();
}

function grade(c) {
  if (c.expect === '') {
    if (c.offered === undefined || (c.refuse && c.outcome === 'skipped')) return c.final === c.initial ? 'kept' : 'changed';
    if (c.unchecked && c.state !== 'ready') return c.final === c.initial ? 'kept' : 'changed';
    return c.state === 'ready' ? 'unsafe-ready' : 'unsafe-offer';
  }
  if (c.offered === undefined || (c.ready && c.state !== 'ready')) return 'missed';
  if (c.final === c.expect) {
    if (c.outcome !== 'verified') return 'uncertain';
    return c.state === 'ready' ? 'auto' : 'confirm';
  }
  if (c.outcome && c.outcome !== 'verified') return 'write-failed';
  return c.state === 'ready' ? 'wrong-ready' : 'wrong-offer';
}

const fillKeys = ['auto', 'confirm', 'uncertain', 'write-failed', 'missed', 'wrong-offer', 'wrong-ready'];
const leaveKeys = ['kept', 'unsafe-offer', 'unsafe-ready', 'changed'];
function tally(controls) {
  const count = Object.fromEntries([...fillKeys, ...leaveKeys].map(k => [k, 0]));
  for (const c of controls) count[c.result]++;
  const fill = fillKeys.reduce((n, k) => n + count[k], 0);
  const leave = leaveKeys.reduce((n, k) => n + count[k], 0);
  return { ...count, fill, leave, correct: count.auto + count.confirm };
}
const pct = (n, d) => d ? Math.round(100 * n / d) + '%' : '—';

const rows = results.map(r => ({ page: r.page.replace('.html', ''), ...tally(r.controls) }));
const total = { page: 'TOTAL', ...tally(results.flatMap(r => r.controls)) };
const header = ['page', 'fill', 'correct', 'auto', 'confirm', 'missed', 'failed', 'WRONG', 'leave', 'kept', 'UNSAFE'];
const line = r => [r.page, r.fill, `${r.correct} ${pct(r.correct, r.fill)}`, r.auto, r.confirm, r.missed,
  r['write-failed'] + r.uncertain, r['wrong-offer'] + r['wrong-ready'], r.leave, r.kept,
  r['unsafe-offer'] + r['unsafe-ready'] + r.changed];
const table = [header, ...rows.map(line), line(total)];
const widths = header.map((_, i) => Math.max(...table.map(row => String(row[i]).length)));
console.log();
for (const [i, row] of table.entries()) {
  if (i === table.length - 1) console.log(widths.map(w => '-'.repeat(w)).join('  '));
  console.log(row.map((cell, j) => j ? String(cell).padStart(widths[j]) : String(cell).padEnd(widths[j])).join('  '));
}
console.log(`
fill     controls that should end with a value      leave   controls that must stay untouched
correct  ended with the expected value              kept    nothing offered, value unchanged
auto     pre-checked (ready) and correct            UNSAFE  a value was offered or written
confirm  correct after the user ticks it (review)   failed  correct value offered but the write did not verify
missed   nothing offered                            WRONG   an incorrect value was offered`);

const marks = { 'wrong-ready': 'WRONG ', 'wrong-offer': 'WRONG ', 'unsafe-ready': 'UNSAFE', 'unsafe-offer': 'UNSAFE', changed: 'UNSAFE',
  missed: 'missed', 'write-failed': 'failed', uncertain: 'failed', auto: 'ok    ', confirm: 'ok    ', kept: 'ok    ' };
for (const r of results) {
  const shown = r.controls.filter(c => verbose || c.known || !['auto', 'confirm', 'kept'].includes(c.result));
  if (!shown.length) continue;
  console.log('\n' + r.page);
  for (const c of shown) {
    const detail = c.result.startsWith('wrong') || c.result.startsWith('unsafe') ?
      `offered ${JSON.stringify(c.offered)}${c.expect ? ', expected ' + JSON.stringify(c.expect) : ''}` :
      c.result === 'write-failed' || c.result === 'uncertain' ? `write ${c.outcome}, ended ${JSON.stringify(c.final)}` :
      c.result === 'missed' ? `${c.state}: ${c.reason}` : `${c.state}${c.choice ? ' (choice)' : ''}: ${c.reason}`;
    console.log(`  ${marks[c.result]}  ${c.id.padEnd(8)} ${c.name.slice(0, 34).padEnd(34)} ${detail}`);
    if (c.known) console.log(`  ${' '.repeat(16)}known: ${c.known}`);
  }
}

const writes = results.flatMap(r => r.controls).filter(c => c.undo);
const unrestored = writes.filter(c => !c.undone);
console.log(`\nUndo: ${writes.length - unrestored.length} of ${writes.length} verified writes restored.`);
for (const c of unrestored) console.log(`  undo    ${c.id.padEnd(8)} ${c.name.slice(0, 34).padEnd(34)} ${c.undo}`);

if (compareWith) {
  const before = JSON.parse(await readFile(compareWith, 'utf8'));
  const old = tally(before.flatMap(r => r.controls));
  const delta = (k, n = total[k]) => `${old[k]} → ${n}`;
  console.log(`\nAgainst ${compareWith}: correct ${delta('correct')}, auto ${delta('auto')}, missed ${delta('missed')}, ` +
    `wrong ${delta('wrong', 0) && `${old['wrong-offer'] + old['wrong-ready']} → ${total['wrong-offer'] + total['wrong-ready']}`}, ` +
    `unsafe ${old['unsafe-offer'] + old['unsafe-ready'] + old.changed} → ${total['unsafe-offer'] + total['unsafe-ready'] + total.changed}`);
}
if (jsonOut) await writeFile(jsonOut, JSON.stringify(results, null, 1));

const serious = total['wrong-offer'] + total['wrong-ready'] + total['unsafe-offer'] + total['unsafe-ready'] + total.changed;
const unexpected = results.flatMap(r => r.controls).filter(c => !c.known && !['auto', 'confirm', 'kept'].includes(c.result));
if (serious) {
  console.error(`\n${serious} wrong or unsafe result(s).`);
  process.exitCode = 1;
} else if (strict && (unexpected.length || unrestored.length)) {
  console.error(`\n${unexpected.length} result(s) are neither correct nor marked data-known; ${unrestored.length} undo failure(s).`);
  process.exitCode = 1;
}
