// Imports real PDFs through the settings page of the packaged extension. The
// browser prints the fictional resumes in fixtures/resumes first.
//
//   pnpm verify:package && CHROMIUM_PATH=/usr/bin/brave-browser node tests/e2e/resume.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const files = unzipSync(await readFile(`apps/extension/.output/latchfill-${version}-chrome.zip`));
const extension = await mkdtemp(join(tmpdir(), 'latchfill-resume-'));
let context;
try {
  for (const [name, data] of Object.entries(files)) {
    const file = resolve(extension, name);
    assert.ok(file.startsWith(extension + sep));
    if (name.endsWith('/')) continue;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_PATH, channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension, '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  context.setDefaultTimeout(8000);
  let outside = 0;
  await context.route(/^https?:/, route => { outside++; return route.abort(); });
  const problems = [];
  let settings;
  for (let i = 0; i < 200 && !settings; i++) {
    settings = context.pages().find(p => p.url().includes('options.html'));
    if (!settings) await new Promise(done => setTimeout(done, 50));
  }
  assert.ok(settings, 'Installation did not open setup');
  settings.on('pageerror', error => problems.push(error.message));
  settings.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });

  const printer = await context.newPage();
  const print = async html => {
    await printer.setContent(html);
    return printer.pdf({ format: 'A4', margin: { top: '1.5cm', left: '1.5cm', right: '1.5cm', bottom: '1.5cm' } });
  };
  const resume = async name => ({ name: name + '.pdf', mimeType: 'application/pdf', buffer: await print(await readFile(`fixtures/resumes/${name}.html`, 'utf8')) });
  const [classic, sidebar, fresher] = [await resume('classic'), await resume('sidebar'), await resume('fresher')];
  const blank = { name: 'scan.pdf', mimeType: 'application/pdf', buffer: await print('<div style="width:200px;height:200px;background:gray"></div>') };
  await settings.bringToFront();
  const card = settings.getByRole('region', { name: 'Import from a resume' });
  const choose = file => card.getByLabel('Resume PDF').setInputFiles(file);
  const offers = () => card.getByRole('listitem').evaluateAll(items => items.map(item =>
    [item.querySelector('small').textContent, item.querySelector('bdi').textContent]));

  // Files that cannot be used say why and change nothing.
  const fake = (name, buffer) => ({ name, mimeType: 'application/pdf', buffer });
  for (const [file, message] of [
    [fake('notes.pdf', Buffer.from('hello')), 'This file is not a PDF.'],
    [fake('broken.pdf', Buffer.from('%PDF-1.7\nnothing else')), 'This PDF could not be read.'],
    [fake('large.pdf', Buffer.alloc(5 * 1024 * 1024 + 1, '%PDF-')), 'Choose a PDF smaller than 5 MB.'],
    [blank, 'No readable text was found.'],
    [fake('locked.pdf', await readFile('fixtures/resumes/locked.pdf')), 'This PDF needs a password.'],
  ]) {
    await choose(file);
    await card.getByRole('alert').filter({ hasText: message }).waitFor();
    assert.equal(await card.getByRole('listitem').count(), 0);
  }

  // Typed text stays, nothing is ticked, and only ticked details reach the form.
  await settings.getByLabel('Profile nickname').fill('Resume test');
  await settings.getByLabel('Phone', { exact: true }).fill('+1 202-555-0100');
  await choose(classic);
  await card.getByText(/Tick the ones that are right/).waitFor();
  assert.equal(await card.getByRole('alert').count(), 0);
  assert.equal(await card.getByRole('checkbox', { checked: true }).count(), 0);
  const seen = Object.fromEntries(await offers());
  assert.equal(seen['Full name'], 'Rowan Vale');
  assert.equal(seen.Employer, 'Tidewater Systems');
  assert.equal(seen['LinkedIn URL'], 'https://www.linkedin.com/in/rowan-vale-sample');
  assert.ok(!JSON.stringify(seen).includes('Frost') && !JSON.stringify(seen).includes('0999'), 'A reference was offered');
  await card.getByText('Replaces “+1 202-555-0100”').waitFor();
  assert.equal(await settings.getByLabel('Full name', { exact: true }).inputValue(), '');
  for (const name of [/^Full name/, /^Employer/, /^Earlier job/, /^Other degree/, /^Degree(?! branch)/, /^Long answer/]) await card.getByRole('checkbox', { name }).check();
  await card.getByRole('button', { name: 'Add 6 to the form' }).click();
  await card.getByText('6 details added below. Check them, then save the profile.').waitFor();
  assert.equal(await settings.getByLabel('Full name', { exact: true }).inputValue(), 'Rowan Vale');
  assert.equal(await settings.getByLabel('Phone', { exact: true }).inputValue(), '+1 202-555-0100');
  assert.equal(await settings.getByLabel('Profile nickname').inputValue(), 'Resume test');
  assert.equal(await settings.getByLabel('Personal email', { exact: true }).inputValue(), '');
  assert.equal(await settings.getByLabel('Employer', { exact: true }).inputValue(), 'Tidewater Systems');
  assert.equal(await settings.getByLabel('Earlier employer').inputValue(), 'Harbour Analytics Ltd');
  await settings.getByLabel('Earlier job title').fill('Junior Data Analyst');

  // Reading does not store anything. Only saving does, and then encrypted.
  const stored = () => settings.evaluate(async () => JSON.stringify([await chrome.storage.local.get(null), await chrome.storage.session.get(null),
    localStorage.length, (await indexedDB.databases()).map(db => db.name)]));
  assert.ok(!(await stored()).includes('Rowan'));
  const phrase = 'resume-' + crypto.randomUUID();
  await settings.getByRole('button', { name: 'Continue to encryption' }).click();
  await settings.getByLabel('Passphrase', { exact: true }).fill(phrase);
  await settings.getByLabel('Confirm passphrase').fill(phrase);
  await settings.getByRole('button', { name: 'Create vault' }).click();
  await settings.getByRole('heading', { name: 'Saved profiles' }).waitFor();
  assert.ok(!(await stored()).includes('Rowan'));
  const mine = settings.getByRole('group', { name: 'Resume test' });
  await mine.getByRole('button').first().click();
  await mine.getByText('Junior Data Analyst').waitFor();

  // Importing the same file again offers only what is still missing.
  await mine.getByRole('button', { name: 'Edit' }).click();
  await choose(classic);
  await card.getByText(/Tick the ones that are right/).waitFor();
  const again = Object.fromEntries(await offers());
  assert.ok(!('Full name' in again) && !('Employer' in again) && 'Personal email' in again);
  // The other layouts, read one after another.
  await choose(sidebar);
  await card.getByText('Marisol Ortega').waitFor();
  assert.equal(Object.fromEntries(await offers())['Job title'], 'Marketing Manager');
  await choose(fresher);
  await card.getByText('Asha Nair').waitFor();
  const school = Object.fromEntries(await offers());
  assert.deepEqual([school['College email'], school['Class 12 percentage'], school['Degree branch']], ['asha.nair@campus.ac.in', '88.5', 'Electronics']);
  assert.ok(!JSON.stringify(school).includes('Suresh'), "A relative's name was offered");
  await card.getByRole('button', { name: 'Discard', exact: true }).click();
  assert.equal(await settings.getByLabel('Full name', { exact: true }).inputValue(), 'Rowan Vale');
  assert.equal(outside, 0);
  assert.deepEqual(problems, []);
  console.log('Resume import passed: 3 layouts, 5 unusable files, nothing ticked, stored or sent.');
} finally {
  await context?.close();
  await rm(extension, { recursive: true, force: true });
}
