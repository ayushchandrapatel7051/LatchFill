// Simulated walkthrough of the pilot task cards. Each invented person from
// fixtures/evaluation gets a fresh browser, sets up a vault through the real
// settings page and works through the tasks in the real toolbar popup.
// This is automation. It says nothing about how long people take, what they
// understand or whether they like it, and it never counts as a participant.
//
//   pnpm verify:package && CHROMIUM_PATH=/usr/bin/brave-browser node --no-warnings tests/e2e/personas.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';

register('../bench/hooks.mjs', import.meta.url);
const { benchProfiles } = await import('../../fixtures/evaluation/profiles.ts');
const { details } = await import('../../packages/profiles/details.ts');
const { modules } = await import('../../packages/profiles/setup.ts');

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const files = unzipSync(await readFile(`apps/extension/.output/latchfill-${version}-chrome.zip`));
const workshop = await readFile('fixtures/pilot/workshop-b.html', 'utf8');
const placement = await readFile('fixtures/placement.html', 'utf8');
const roles = {
  ishaan: 'Student', grace: 'Student', tomas: 'Job seeker', fatima: 'Working professional', kwame: 'Teacher or professor', linnea: 'Researcher',
  noa: 'Freelancer', harold: 'General user', mei: 'Business owner', sofia: 'General user', ade: 'Custom profile', jamal: 'Working professional',
};
const only = process.argv.slice(2);
const people = Object.keys(roles).filter(key => !only.length || only.includes(key));

async function walk(key, extension) {
  const person = benchProfiles[key];
  const own = [person.fullName, person.phone, person.personalEmail, person.collegeEmail, ...Object.values(person.details ?? {}),
    ...Object.values(person.modules ?? {})].filter(value => value && value.length > 4);
  const phrase = 'walkthrough-' + crypto.randomUUID();
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_PATH, channel: 'chromium',
    args: ['--enable-unsafe-extension-debugging', '--disable-extensions-except=' + extension, '--load-extension=' + extension,
      '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    context.setDefaultTimeout(10_000);
    let outside = 0;
    await context.route(/^https?:/, route => { outside++; return route.abort(); });
    const isWorker = worker => worker.url().endsWith('/background.js');
    const worker = context.serviceWorkers().find(isWorker) ?? await context.waitForEvent('serviceworker', isWorker);
    const id = new URL(worker.url()).hostname;
    let settings;
    for (let i = 0; i < 200 && !settings; i++) {
      settings = context.pages().find(p => p.url().includes('options.html'));
      if (!settings) await new Promise(done => setTimeout(done, 50));
    }
    assert.ok(settings, 'Installation did not open setup');

    // Setup: type every saved detail, then encrypt.
    let typed = 0;
    const put = async (scope, label, value) => { await scope.getByLabel(label, { exact: true }).fill(value); typed++; };
    await settings.getByRole('checkbox', { name: roles[key], exact: true }).check();
    await put(settings, 'Full name', person.fullName);
    await put(settings, 'Phone', person.phone);
    if (person.personalEmail) await put(settings, 'Personal email', person.personalEmail);
    if (person.collegeEmail) await put(settings, 'College email', person.collegeEmail);
    if (person.details?.birthDate) await put(settings, 'Date of birth', person.details.birthDate);
    const wanted = new Map();
    const want = (section, label, value) => { if (value) wanted.set(section, [...wanted.get(section) ?? [], [label, value]]); };
    for (const [section, value] of Object.entries(person.modules ?? {})) want(section, modules[section], value);
    for (const [name, value] of Object.entries(person.details ?? {})) {
      if (name === 'birthDate') continue;
      if (details[name][0] === 'Basic') { if (value) await put(settings, details[name][1], value); }
      else want(details[name][0], details[name][1], value);
    }
    await settings.locator('summary').filter({ hasText: 'All sections' }).click();
    for (const [section, entries] of wanted) {
      const card = settings.locator('details.module').filter({ has: settings.locator('summary span', { hasText: new RegExp('^' + section + '$') }) });
      if (!await card.count()) await settings.locator('details.section:not(.module)').getByRole('checkbox', { name: section, exact: true }).check();
      await card.locator('summary').click();
      for (const [label, value] of entries) await put(card, label, value);
      if (section === 'Education') for (const [i, r] of person.results.entries()) {
        await card.getByRole('button', { name: 'Add result' }).click();
        const row = card.locator('.result-row').nth(i);
        await row.getByLabel('Semester').fill(String(r.semester));
        await row.getByLabel('Metric').selectOption(r.metric);
        await row.getByLabel('Scale').selectOption(String(r.scale));
        await row.getByLabel('Grade').fill(r.value);
        typed += 2;
      }
    }
    await settings.getByRole('button', { name: 'Continue to encryption' }).click();
    await settings.getByLabel('Passphrase', { exact: true }).fill(phrase);
    await settings.getByLabel('Confirm passphrase').fill(phrase);
    await settings.getByRole('button', { name: 'Create vault' }).click();
    await settings.getByRole('heading', { name: 'Saved profiles' }).waitFor();

    // The real toolbar popup, driven from an extension page.
    const site = await context.newPage();
    await site.route('https://placement.example/**', route => route.fulfill({ contentType: 'text/html',
      body: route.request().url().endsWith('/placement') ? placement : workshop }));
    const cdp = await context.browser().newBrowserCDPSession();
    const popup = (action, ...args) => settings.evaluate(([action, args]) => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      if (!view) return undefined;
      const { document: page } = view;
      const button = name => [...page.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent.trim()).startsWith(name));
      if (action === 'text') return page.body?.innerText;
      if (action === 'press') { button(args[0]).click(); return true; }
      if (action === 'type') {
        const input = page.querySelector(args[0]);
        Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value').set.call(input, args[1]);
        input.dispatchEvent(new view.Event('input', { bubbles: true }));
        return true;
      }
      const rows = [...page.querySelectorAll('li.row')];
      if (action === 'rows') return rows.map(li => ({ label: li.querySelector('.row-label').textContent, state: li.dataset.state,
        value: li.querySelector('.answer bdi')?.textContent, checked: li.querySelector('.check').checked }));
      if (action === 'tick') rows.find(li => li.querySelector('.row-label').textContent === args[0]).querySelector('.check').click();
      if (action === 'profile') [...page.querySelectorAll('fieldset.profile-card')].find(card => card.getAttribute('aria-label') === args[0])
        .querySelector('.btn.primary').click();
      return true;
    }, [action, args]);
    const see = async wording => {
      for (let i = 0; i < 200; i++) {
        const text = await popup('text');
        if (text && (wording instanceof RegExp ? wording.test(text) : text.includes(wording))) return text;
        await new Promise(done => setTimeout(done, 50));
      }
      throw Error('The popup never showed ' + wording + '. It showed: ' + await popup('text'));
    };
    const close = async () => {
      await settings.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]?.close());
      await settings.waitForFunction(() => !chrome.extension.getViews({ type: 'popup' }).length);
    };
    const visit = async (path, wording) => {
      await site.goto('https://placement.example/' + path);
      await site.evaluate(() => {
        window.submissions = 0;
        document.addEventListener('submit', event => { event.preventDefault(); window.submissions++; });
      });
      await site.bringToFront();
      const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      await cdp.send('Extensions.triggerAction', { id, targetId: targetInfos.find(info => info.url === site.url()).targetId });
      return see(wording);
    };
    const values = () => site.evaluate(() => Object.fromEntries([...document.querySelectorAll('input')].map(input => [input.labels[0].innerText.trim(), input.value])));
    const submitted = () => site.evaluate(() => window.submissions);

    // Task 1. Register for the workshop. Leave unknown answers blank.
    const card = { 'Full name': person.fullName, 'Personal email': person.personalEmail ?? '', 'Work email': person.details?.workEmail ?? '',
      Phone: person.phone, 'Current city': person.modules?.Address ?? '', 'Preferred city': person.modules?.Preferences ?? '', 'Verification code': '' };
    const expected = Object.fromEntries(Object.entries(card).map(([label, value]) => [label, value]));
    await visit('workshop', 'Review answers');
    assert.ok(Object.values(await values()).every(value => value === ''), 'The page changed before approval');
    const offered = await popup('rows');
    for (const row of offered) if (row.value) assert.equal(row.value, expected[row.label], 'Wrong answer offered for ' + row.label);
    let actions = 1;
    for (const row of offered) if (row.value && !row.checked) { await popup('tick', row.label); actions++; }
    await popup('press', 'Fill ');
    actions++;
    const answers = Object.values(expected).filter(Boolean).length;
    await see(answers + ' verified · 0 skipped');
    assert.deepEqual(await values(), expected);

    // Task 4. Change one answer on the page, then undo. The change must survive.
    await site.evaluate(() => {
      const input = [...document.querySelectorAll('input')].find(el => el.labels[0].innerText.trim() === 'Full name');
      input.value = 'Edited by hand';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await popup('press', 'Undo unchanged fields');
    await see(`${answers - 1} restored · 1 left unchanged`);
    const after = await values();
    assert.equal(after['Full name'], 'Edited by hand');
    assert.ok(Object.entries(after).every(([label, value]) => label === 'Full name' || value === ''), 'Undo left an answer behind');
    assert.equal(await submitted(), 0);
    await close();

    // Task 2. The semester question. Only an exact semester four record counts.
    await visit('placement', 'Review answers');
    const grades = Object.fromEntries((await popup('rows')).map(row => [row.label, row]));
    const semester4 = person.results.find(r => r.metric === 'CGPA' && r.semester === 4)?.value;
    assert.equal(grades['CGPA through semester 4'].value, semester4);
    assert.equal(grades['College email'].value, person.collegeEmail || undefined);
    assert.equal(grades.Aggregate.value, undefined);
    assert.ok(!('One time password' in grades));
    await close();

    // Task 3. Help Dev. A second profile sees none of the first one's answers.
    await settings.bringToFront();
    await settings.reload();
    await settings.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    await settings.getByRole('button', { name: 'Add profile' }).click();
    await settings.getByLabel('Profile nickname').fill('Dev');
    await settings.getByLabel('Full name', { exact: true }).fill('Dev Rao');
    await settings.getByRole('button', { name: 'Save profile' }).click();
    await settings.getByRole('group', { name: 'Dev' }).waitFor();
    await visit('workshop', 'Choose a profile');
    await popup('profile', 'Dev');
    const devText = await see('Review answers');
    for (const fact of own) assert.ok(!devText.includes(fact), "Another profile's answer appeared for Dev");
    await popup('press', 'Fill 1 selected');
    await see('1 verified · 0 skipped');
    assert.deepEqual(Object.values(await values()).filter(Boolean), ['Dev Rao']);
    assert.equal(await submitted(), 0);

    // The page's own scripts and the injected world cannot reach the unlocked key.
    const reach = await settings.evaluate(async () => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      const [tab] = await view.chrome.tabs.query({ url: undefined, active: true, currentWindow: true });
      const [{ result }] = await view.chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => {
        try { return Object.keys(await chrome.storage.session.get(null)).length; } catch { return 'refused'; }
      } });
      return result;
    });
    assert.equal(reach, 'refused', 'A page context could read session storage');
    assert.equal(await site.evaluate(id => fetch(`chrome-extension://${id}/review.html`).then(() => true, () => false), id), false);
    await close();

    // Task 5. Lock. The site remembers Dev, never the first person. The next
    // review asks for the passphrase and refuses a wrong one.
    const again = await visit('workshop', 'Review answers');
    for (const fact of own) assert.ok(!again.includes(fact), "The wrong profile opened on a remembered site");
    await popup('press', 'Lock now');
    await settings.waitForFunction(async () => !chrome.extension.getViews({ type: 'popup' }).length &&
      !Object.keys(await chrome.storage.session.get(null)).length);
    const locked = await visit('workshop', 'Unlock your vault');
    for (const fact of own) assert.ok(!locked.includes(fact), 'A saved answer showed while locked');
    await popup('type', 'input[name=phrase]', 'not-the-passphrase');
    await popup('press', 'Unlock');
    await see('Could not open the vault.');
    await popup('type', 'input[name=phrase]', phrase);
    await popup('press', 'Unlock');
    assert.ok((await see('Review answers')).includes('Dev Rao'));
    await close();
    const stored = await settings.evaluate(async () => {
      const db = await new Promise((done, fail) => { const r = indexedDB.open('latchfill'); r.onsuccess = () => done(r.result); r.onerror = fail; });
      const raw = await new Promise(done => { const r = db.transaction('encrypted').objectStore('encrypted').get('current'); r.onsuccess = () => done(r.result); });
      db.close();
      return raw + JSON.stringify(await chrome.storage.local.get(null));
    });
    for (const fact of [...own, phrase]) assert.ok(!stored.includes(fact), 'A saved answer or passphrase was stored as plain text');
    assert.equal(outside, 0, 'Unexpected outside request');
    return { person: key, role: roles[key], detailsTyped: typed, workshopAnswers: answers,
      preChecked: offered.filter(row => row.checked).length, fieldsByHand: answers, assistedActions: actions };
  } finally { await context.close(); }
}

const folder = await mkdtemp(join(tmpdir(), 'latchfill-people-'));
const passed = [], failed = [];
try {
  for (const [name, data] of Object.entries(files)) {
    const file = resolve(folder, name);
    assert.ok(file.startsWith(folder + sep));
    if (name.endsWith('/')) continue;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  const queue = [...people];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let key = queue.shift(); key; key = queue.shift()) {
      try { passed.push(await walk(key, folder)); } catch (error) { failed.push([key, error]); }
    }
  }));
} finally { await rm(folder, { recursive: true, force: true }); }
console.table(passed.sort((a, b) => people.indexOf(a.person) - people.indexOf(b.person)));
for (const [key, error] of failed) console.error(`\n${key} failed\n${error.stack}`);
console.log(`${passed.length} of ${people.length} simulated people finished every task. No human participants, times or opinions.`);
if (failed.length) process.exitCode = 1;
