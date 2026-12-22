// Release lifecycle check: clean install, unsupported pages, update over a saved vault, and uninstall.
// Needs a Chromium build that supports Extensions.loadUnpacked over the debugging protocol (Chrome 134 or later).
//
//   git archive <previous release> | tar -x -C /tmp/previous && (cd /tmp/previous && pnpm install --frozen-lockfile && pnpm build)
//   pnpm verify:package && mkdir -p /tmp/candidate && unzip -o apps/extension/.output/latchfill-*-chrome.zip -d /tmp/candidate
//   CHROMIUM_PATH=/usr/bin/google-chrome node tests/e2e/lifecycle.mjs /tmp/previous/apps/extension/.output/chrome-mv3 /tmp/candidate
//
// Uses fictional data and a disposable browser profile. Blocks and counts outside network requests.
import { chromium } from 'playwright-core';
import { mkdtemp, rm, cp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [oldBuild, newBuild] = process.argv.slice(2);
if (!oldBuild || !newBuild || !process.env.CHROMIUM_PATH) throw new Error('Usage: CHROMIUM_PATH=... node tests/e2e/lifecycle.mjs <previous build> <candidate build>');
const results = [];
const step = (name, detail = '') => { results.push(`PASS ${name}${detail ? ' — ' + detail : ''}`); console.log(results.at(-1)); };
const external = [];
const open = [];

async function launch(userData) {
  const context = await chromium.launchPersistentContext(userData, {
    executablePath: process.env.CHROMIUM_PATH, headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  open.push(context);
  context.setDefaultTimeout(10000);
  context.on('request', request => {
    const url = request.url();
    if (/^https?:/.test(url) && !/^https:\/\/(?:form|plain)\.example\//.test(url.replace(/^http:/, 'https:'))) external.push(url);
  });
  const cdp = await context.browser().newBrowserCDPSession();
  return { context, cdp };
}

async function tab(context, match) {
  for (let i = 0; i < 200; i++) {
    const page = context.pages().find(p => match(p.url()));
    if (page) return page;
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('No tab matching ' + match);
}

const phrase = 'lifecycle-' + crypto.randomUUID();
const dirs = [];
try {
  // 1. Clean install of the release candidate.
  const user1 = await mkdtemp(join(tmpdir(), 'lf-clean-')); dirs.push(user1);
  {
    const { context, cdp } = await launch(user1);
    const version = await context.browser().version();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: newBuild });
    const setup = await tab(context, url => url.startsWith(`chrome-extension://${id}/options.html`));
    await setup.getByRole('heading', { name: 'Set up your profile' }).waitFor();
    step('clean install opens setup', `Chrome ${version}, id ${id}`);
    const manifest = await setup.evaluate(() => chrome.runtime.getManifest());
    assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'sidePanel', 'storage']);
    assert.equal(manifest.host_permissions, undefined);
    assert.equal(manifest.content_scripts, undefined);
    step('installed manifest', `${manifest.name} ${manifest.version}, permissions ${manifest.permissions.join(', ')}, no host permissions or content scripts`);
    assert.deepEqual(await setup.evaluate(async () => [await chrome.storage.local.get(null), await chrome.storage.session.get(null)]), [{}, {}]);
    step('nothing stored before setup');
    const docs = await setup.evaluate(async () => Promise.all(['PRIVACY.txt', 'LICENSE.txt', 'THIRD_PARTY_NOTICES.txt']
      .map(async path => (await fetch(chrome.runtime.getURL(path))).text())));
    assert.ok(docs[0].startsWith('# LatchFill Privacy Policy') && docs[0].includes('private vulnerability reporting'));
    assert.ok(docs[1].startsWith('MIT License'));
    assert.ok(docs[2].includes('react@'));
    step('offline documents', 'privacy policy has the private reporting link; MIT license and notices bundled');

    // Blocked and unsupported pages give a message instead of a review.
    const source = await context.newPage();
    await source.route('http://plain.example/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Plain</title><form><label>Name <input name="name"></label></form>' }));
    const pages = [['http page', 'http://plain.example/form'], ['Chrome page', 'chrome://version/'], ['blank page', 'about:blank']];
    for (const [name, url] of pages) {
      await source.goto(url);
      await source.bringToFront();
      const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      const target = targetInfos.find(info => info.url === source.url());
      await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });
      await setup.waitForFunction(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('main, h1, h2')?.textContent);
      await setup.waitForTimeout(400);
      const text = await setup.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.body.innerText.replace(/\s+/g, ' ').trim());
      assert.ok(!/eligible/i.test(text), name + ' was reviewed: ' + text);
      assert.equal(await source.evaluate(() => document.querySelector('input')?.value ?? null), url.startsWith('http:') ? '' : null);
      step(`${name} not reviewed`, JSON.stringify(text.slice(0, 160)));
      await setup.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].close());
      await setup.waitForFunction(() => chrome.extension.getViews({ type: 'popup' }).length === 0);
    }
    await context.close();
  }

  // 2. Update from the earlier public build with a saved vault.
  const user2 = await mkdtemp(join(tmpdir(), 'lf-update-')); dirs.push(user2);
  const installed = await mkdtemp(join(tmpdir(), 'lf-unpacked-')); dirs.push(installed);
  await cp(oldBuild, installed, { recursive: true });
  {
    const { context, cdp } = await launch(user2);
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: installed });
    const setup = await tab(context, url => url.startsWith(`chrome-extension://${id}/options.html`));
    await setup.getByRole('heading', { name: 'Set up your profile' }).waitFor();
    const candidate = await readFile(join(newBuild, 'PRIVACY.txt'), 'utf8');
    await setup.getByLabel('Profile nickname').fill('Update test');
    await setup.getByLabel('Full name', { exact: true }).fill('Asha Verma');
    await setup.getByLabel('Personal email', { exact: true }).fill('asha@sample.example');
    await setup.getByRole('button', { name: 'Continue to encryption' }).click();
    await setup.getByLabel('Passphrase', { exact: true }).fill(phrase);
    await setup.getByLabel('Confirm passphrase').fill(phrase);
    await setup.getByRole('button', { name: 'Create vault' }).click();
    await setup.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    await setup.getByText('Update test').first().waitFor();
    step('previous build created a vault with one profile');

    // Replace the files in place and reload, as an update would.
    for (const entry of await readdir(installed)) await rm(join(installed, entry), { recursive: true, force: true });
    await cp(newBuild, installed, { recursive: true });
    const tabsBefore = context.pages().length;
    const reloaded = await cdp.send('Extensions.loadUnpacked', { path: installed });
    assert.equal(reloaded.id, id, 'update keeps the id');
    await new Promise(r => setTimeout(r, 1500));
    const options = await context.newPage();
    await options.goto(`chrome-extension://${id}/options.html`);
    const after = await options.evaluate(() => fetch(chrome.runtime.getURL('PRIVACY.txt')).then(r => r.text()));
    assert.equal(after, candidate.replace(/^\uFEFF/, ''), 'candidate build is active');
    const setupTabs = context.pages().filter(p => p.url().includes('options.html#setup')).length;
    assert.equal(setupTabs, 0, 'update must not open setup again');
    step('update applied without reopening setup', `tabs before ${tabsBefore}, setup tabs after ${setupTabs}`);
    await options.getByRole('heading', { name: 'Unlock your vault' }).waitFor();
    assert.deepEqual(await options.evaluate(() => chrome.storage.session.get(null)), {});
    step('update ended the unlock', 'settings shows the passphrase form; session storage empty');
    await options.getByLabel('Passphrase', { exact: true }).fill('wrong-' + phrase);
    await options.getByRole('button', { name: 'Unlock', exact: true }).click();
    const refusal = (await options.getByText('Could not open the vault. Check the passphrase and try again.').innerText()).trim();
    await options.getByRole('heading', { name: 'Unlock your vault' }).waitFor();
    step('wrong passphrase refused', JSON.stringify(refusal));
    await options.getByLabel('Passphrase', { exact: true }).fill(phrase);
    await options.getByRole('button', { name: 'Unlock', exact: true }).click();
    await options.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    await options.getByText('Update test').first().click();
    await options.getByText('Asha Verma').first().waitFor();
    await options.getByText('asha@sample.example').first().waitFor();
    step('profile from the earlier build opens in the new build', 'name and email intact');

    // 3. Uninstall removes local data.
    await cdp.send('Extensions.uninstall', { id });
    await new Promise(r => setTimeout(r, 2000));
    step('uninstall completed');
    const again = await cdp.send('Extensions.loadUnpacked', { path: installed });
    assert.equal(again.id, id, 'same unpacked path keeps the id');
    const fresh = await tab(context, url => url.startsWith(`chrome-extension://${id}/options.html#setup`));
    await fresh.getByRole('heading', { name: 'Set up your profile' }).waitFor();
    const leftovers = await fresh.evaluate(async () => [
      (await indexedDB.databases()).map(db => db.name), await chrome.storage.local.get(null), await chrome.storage.session.get(null),
    ]);
    assert.deepEqual(leftovers, [[], {}, {}]);
    await fresh.goto(`chrome-extension://${id}/options.html`);
    await fresh.getByRole('heading', { name: 'Set up your profile' }).waitFor();
    step('reinstall after uninstall starts empty', 'no IndexedDB vault, no local or session storage; settings opens setup');
    await context.close();
  }
  assert.deepEqual(external, []);
  step('no outside network requests', `${external.length} observed`);
  console.log('\nALL PASSED');
} catch (error) {
  console.log('FAIL', error.message.split('\n').slice(0, 6).join('\n'));
  process.exitCode = 1;
} finally {
  for (const context of open) await context.close().catch(() => {});
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
}
