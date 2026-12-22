import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { checkReflow, doubleZoom, tabTo } from './reflow.mjs';
import { rehearseWorkshops } from './pilot.mjs';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const practice = process.argv.includes("--fixture");
const directory = practice ? ".fixture-output" : ".output";
const files = unzipSync(await readFile(`apps/extension/${directory}/latchfill-${version}-chrome.zip`));
const extension = await mkdtemp(join(tmpdir(), 'latchfill-'));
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
    executablePath: process.env.CHROMIUM_PATH,
    channel: 'chromium',
    args: [
      '--enable-unsafe-extension-debugging',
      '--disable-extensions-except=' + extension,
      '--load-extension=' + extension,
      '--host-resolver-rules=MAP * ~NOTFOUND',
    ],
  });
  context.setDefaultTimeout(8000);
  let external = 0;
  let leaked = false;
  const markers = ['mira@campus.example', 'mira@home.example'];
  context.on('console', event => {
    if (markers.some(value => event.text().includes(value))) leaked = true;
  });
  await context.route(/^https?:/, route => {
    external++;
    return route.abort();
  });

  const isWorker = worker => worker.url().endsWith('/background.js');
  const worker = context.serviceWorkers().find(isWorker)
    ?? await context.waitForEvent('serviceworker', isWorker);
  const base = new URL(worker.url());
  assert.equal(base.protocol, 'chrome-extension:');

  async function installedOptions(browser) {
    for (let i = 0; i < 100; i++) {
      const installed = browser.pages().find(p => p.url().includes('options.html'));
      if (installed) return installed;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error('Installation did not open setup');
  }
  const options = await installedOptions(context);
  await options.getByRole('heading', { name: 'Set up your profile' }).waitFor();
  await options.locator('.brand img').evaluate(image => image.decode());
  const iconsValid = await options.evaluate(async () => {
    const { icons } = chrome.runtime.getManifest();
    for (const [size, path] of Object.entries(icons)) {
      const image = new Image();
      image.src = chrome.runtime.getURL(path);
      await image.decode();
      if (image.naturalWidth !== Number(size) || image.naturalHeight !== Number(size)) return false;
    }
    return true;
  });
  assert.ok(iconsValid, 'Packaged icon dimensions do not match the manifest');
  await options.getByText(/website can read your answers immediately, even before you submit/).waitFor();
  for (const [name, path] of [
    ['Privacy policy', 'PRIVACY.txt'],
    ['License', 'LICENSE.txt'],
    ['Third-party notices', 'THIRD_PARTY_NOTICES.txt'],
  ]) {
    const [document] = await Promise.all([
      context.waitForEvent('page'),
      options.getByRole('link', { name, exact: true }).click(),
    ]);
    await document.waitForURL(new URL(path, base).href);
    const text = Buffer.from(files[path]).toString().replaceAll('\r\n', '\n').trim();
    assert.equal((await document.locator('body').innerText()).trim(), text);
    await document.close();
  }
  // College email is asked only of a student, teacher or professor. A typed
  // address stays visible after the role is cleared, so it is never dropped unseen.
  const collegeField = options.getByLabel('College email');
  const roleBox = name => options.getByRole('checkbox', { name, exact: true });
  assert.equal(await collegeField.count(), 0);
  for (const role of ['Job seeker', 'Working professional', 'Researcher', 'General user']) {
    await roleBox(role).check();
    assert.equal(await collegeField.count(), 0, role + ' should not ask for a college email');
    await roleBox(role).uncheck();
  }
  for (const role of ['Student', 'Teacher or professor']) {
    await roleBox(role).check();
    await collegeField.waitFor();
    await roleBox(role).uncheck();
    await collegeField.waitFor({ state: 'detached' });
  }
  await roleBox('Student').check();
  await collegeField.fill('kept@campus.example');
  await roleBox('Student').uncheck();
  assert.equal(await collegeField.inputValue(), 'kept@campus.example');
  await collegeField.fill('');
  await collegeField.waitFor({ state: 'detached' });
  await options.getByRole('button', { name: 'Skip for now' }).click();
  await options.getByRole('heading', { name: 'Profiles' }).waitFor();

  const review = await context.newPage();
  await review.goto(new URL('review.html', base).href);
  await review.getByRole('heading', { name: 'No form connected' }).waitFor();
  await Promise.all([
    review.waitForEvent('close'),
    review.getByRole('button', { name: 'Close review' }).click().catch(error => { if (!review.isClosed()) throw error; }),
  ]);
  const fixture = await readFile('fixtures/placement.html', 'utf8');
  const source = await context.newPage();
  await source.route('https://placement.example/**', route =>
    route.fulfill({ contentType: 'text/html', body: fixture }));
  await source.goto('https://placement.example/first');
  const browserSession = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await browserSession.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const targetInfo = targetInfos.find(info => info.url === source.url());
  const action = async () => {
    await source.bringToFront();
    const count = context.pages().length;
    await browserSession.send('Extensions.triggerAction', { id: base.hostname, targetId: targetInfo.targetId });
    await options.waitForFunction(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('h1'));
    assert.equal(context.pages().length, count);
  };
  async function dismiss() {
    await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].close());
    await options.waitForFunction(() => chrome.extension.getViews({ type: 'popup' }).length === 0);
  }
  await action();
  await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]
    .document.querySelector('.brand img').decode());
  assert.ok(await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]
    .document.body.innerText.includes('4 eligible')));
  await options.waitForFunction(() => {
    const popup = chrome.extension.getViews({ type: 'popup' })[0];
    return popup.innerWidth >= 420 && popup.document.querySelector('.scroll').clientHeight >= 200;
  });
  await dismiss();

  // Playwright does not expose toolbar views as Pages. For the long-running
  // interaction suite, host the same document in a tab with a simulated popup
  // view and the same activeTab grant. Only the harness supplies these stubs.
  async function invoke() {
    await source.bringToFront();
    const tabId = await options.evaluate(async () => (await chrome.tabs.query({
      active: true, currentWindow: true,
    }))[0].id);
    const page = await context.newPage();
    await page.addInitScript(id => {
      chrome.extension.getViews = () => [window];
      chrome.tabs.query = async () => [await chrome.tabs.get(id)];
    }, tabId);
    await page.goto(new URL('review.html', base).href);
    return page;
  }
  if (!practice && process.env.LATCHFILL_MEASURE) {
    await source.evaluate(() => {
      document.body.innerHTML = '<form style="display:grid;grid-template-columns: repeat(5,1fr)">' +
        Array.from({ length: 50 }, (_, n) => '<label style="display:grid">Question ' +
          n + '<input style="width:90%"></label>').join('') + '</form>';
    });
    const samples = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      await action();
      assert.ok(await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]
        .document.body.innerText.includes('50 eligible')));
      samples.push(Math.round(performance.now() - start));
      await dismiss();
    }
    console.log('Toolbar to temporary preview in ms', samples.join(','));
    await source.goto('https://placement.example/first');
  }
  const first = await invoke();
  await first.getByText('https://placement.example', { exact: true }).waitFor();
  await first.getByText("4 eligible · 1 protected · 0 skipped").waitFor();
  assert.equal(first.url(), new URL('review.html', base).href);
  if (practice) {
    await first.getByText('3 selected', { exact: true }).waitFor();
    await first.getByText('8.68', { exact: true }).waitFor();
    await first.getByLabel('Personal email').uncheck();
    await first.getByText('2 selected', { exact: true }).waitFor();
    assert.equal(await first.getByLabel('Aggregate').isDisabled(), true);
  } else {
    await first.getByText('0 selected').waitFor();
  }
  assert.deepEqual(await source.locator('input').evaluateAll(nodes => nodes.map(n => n.value)), Array(5).fill(''));
  // Opening LatchFill again takes over. The older review stops and locks.
  const newer = await invoke();
  await newer.getByText("4 eligible · 1 protected · 0 skipped").waitFor();
  await first.getByRole('heading', { name: 'Review closed' }).waitFor();
  assert.equal(await first.getByRole('button', { name: /^Fill / }).count(), 0);
  assert.deepEqual(await options.evaluate(async () =>
    Object.keys(await chrome.storage.session.get(null))), []);
  await first.close();
  await source.bringToFront();
  await source.goto('https://placement.example/second');
  await newer.bringToFront();
  await newer.getByText('Review expired').waitFor();
  await newer.close();
  if (!practice) {
    await rehearseWorkshops(source, invoke);
    await source.goto('https://placement.example/second');
    const temporary = await invoke();
    await temporary.getByRole('button', { name: 'Quick setup' }).click();
    // A file picker would close the popup, so only settings imports a resume.
    await temporary.getByLabel('Full name', { exact: true }).waitFor();
    assert.equal(await temporary.getByText('Import from a resume').count(), 0);
    await doubleZoom(temporary, 640);
    await temporary.getByLabel('Student', { exact: true }).check();
    await temporary.getByText('Education', { exact: true }).filter({ visible: true }).click();
    await temporary.getByLabel('Institution', { exact: true }).fill('Practice campus');
    await temporary.getByLabel('Student', { exact: true }).uncheck();
    await temporary.getByLabel('Job seeker', { exact: true }).check();
    await temporary.getByText('Education', { exact: true }).filter({ visible: true }).click();
    assert.equal(await temporary.getByLabel('Institution', { exact: true }).inputValue(), 'Practice campus');
    await temporary.getByLabel('Personal email', { exact: true }).fill('practice@home.example');
    await temporary.getByRole('button', { name: 'Add custom detail' }).click();
    await temporary.getByLabel('Custom label').fill('OTP');
    await temporary.getByLabel('Custom answer').fill('refuse');
    await temporary.getByRole('button', { name: 'Use once' }).click();
    await temporary.getByRole('alert').waitFor();
    await checkReflow(temporary);
    await temporary.getByRole('button', { name: 'Remove', exact: true }).click();
    await temporary.getByRole('button', { name: 'Use once' }).click();
    await temporary.getByText('1 selected', { exact: true }).waitFor();
    assert.equal(await source.locator('#personal').inputValue(), '');
    await temporary.getByRole('button', { name: 'Fill 1 selected' }).click();
    await temporary.getByText('1 verified · 0 skipped').waitFor();
    assert.equal(await source.locator('#personal').inputValue(), 'practice@home.example');
    await temporary.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await temporary.getByText('1 restored · 0 left unchanged').waitFor();
    await temporary.close();
    const fresh = await invoke();
    await fresh.getByText('0 selected', { exact: true }).waitFor();
    assert.deepEqual(await fresh.evaluate(async () => [
      await chrome.storage.local.get(null), await chrome.storage.session.get(null),
      await indexedDB.databases(), localStorage.length, sessionStorage.length,
    ]), [{}, {}, [], 0, 0]);
    await fresh.close();
    const save = await invoke();
    const passphrase = crypto.randomUUID();
    const marker = crypto.randomUUID() + '@home.example';
    markers.push(marker, passphrase);
    await save.getByRole('button', { name: 'Quick setup' }).click();
    await save.getByLabel('Personal email', { exact: true }).fill(marker);
    await save.getByLabel('Date of birth', { exact: true }).fill('2000-02-29');
    await save.getByRole('button', { name: 'Use once' }).click();
    await save.getByRole('button', { name: 'Save in vault' }).click();
    await save.getByLabel('Passphrase', { exact: true }).fill(passphrase);
    await save.getByLabel('Confirm passphrase').fill(passphrase);
    await save.getByRole('button', { name: 'Create vault' }).click();
    await save.getByText(/Saved profile/).waitFor();
    await doubleZoom(save);
    const hidden = await save.evaluate(async ([marker, phrase]) => {
      const raw = await new Promise(resolve => {
        const request = indexedDB.open('latchfill');
        request.onsuccess = () => {
          const db = request.result;
          const get = db.transaction('encrypted').objectStore('encrypted').get('current');
          get.onsuccess = () => resolve(get.result);
          db.close();
        };
      });
      const surfaces = JSON.stringify([raw, location.href, await chrome.storage.session.get(null),
        await chrome.storage.local.get(null), localStorage, sessionStorage]);
      return !!raw && !surfaces.includes(marker) && !surfaces.includes(phrase);
    }, [marker, passphrase]);
    assert.ok(hidden);
    await tabTo(save, 'Lock now');
    await Promise.all([save.waitForEvent('close'),
      save.keyboard.press('Enter').catch(e => { if (!save.isClosed()) throw e; })]);
    const reopen = await invoke();
    const enter = async value => {
      await reopen.getByLabel('Passphrase', { exact: true }).fill(value);
      await reopen.getByRole('button', { name: 'Unlock', exact: true }).click();
    };
    await enter(crypto.randomUUID());
    await reopen.getByText(/Could not open/).waitFor();
    await enter(passphrase);
    await reopen.getByText('1 selected', { exact: true }).waitFor();
    assert.ok(await reopen.evaluate(m => document.body.innerText.includes(m), marker));
    await reopen.evaluate(() => {
      const future = Date.now() + 121000;
      Date.now = () => future;
      window.dispatchEvent(new Event('focus'));
    });
    await reopen.getByText('Review expired').waitFor();
    assert.ok(await reopen.evaluate(m => !document.body.innerText.includes(m), marker));
    await reopen.close();
    await action();
    assert.ok(await options.evaluate(() => {
      const doc = chrome.extension.getViews({ type: 'popup' })[0].document;
      // The header holds the profile, settings and lock, so most of the popup shows answers.
      const footer = doc.querySelector('.action-bar').getBoundingClientRect();
      return doc.querySelector('button[aria-label^="Switch profile"]') && doc.querySelector('.vault-nav [aria-label="Lock now"]') &&
        footer.bottom <= 601 && footer.height <= 112 && doc.querySelector('.rows').getBoundingClientRect().top <= 140 &&
        doc.body.scrollWidth <= 420;
    }));
    await dismiss();
    await options.bringToFront();
    const press = (name) => options.getByRole('button', { name, exact: true }).click();
    await press('Manage vault');
    const [download] = await Promise.all([options.waitForEvent('download'), press('Download backup')]);
    const file = await readFile(await download.path());
    assert.ok(!file.includes(marker) && !file.includes(passphrase));
    const backup = async (buffer, phrase) => {
      await options.getByLabel('Backup file').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer });
      await options.getByLabel('Backup passphrase').fill(phrase);
      await press('Verify backup');
    };
    const next = crypto.randomUUID();
    await options.getByLabel('Current passphrase').fill(passphrase);
    await options.getByLabel('New passphrase', { exact: true }).fill(next);
    await options.getByLabel('Confirm new passphrase').fill(next);
    await press('Change passphrase');
    await options.getByText(/Passphrase changed/).waitFor();
    await backup(file, next);
    await options.getByText(/Could not complete/).waitFor();
    await backup(file, passphrase);
    await options.getByText(/Restore requires an empty vault/).waitFor();
    assert.equal(await options.getByRole('button', { name: 'Restore verified backup' }).count(), 0);
    await press('Reset vault');
    await press('Cancel reset');
    await options.getByText('Reset cancelled.').waitFor();
    await press('Lock now');
    await options.getByText('Session locked.').waitFor();
    const rotated = await invoke();
    await rotated.getByLabel('Passphrase', { exact: true }).fill(next);
    await rotated.getByRole('button', { name: 'Unlock', exact: true }).click();
    await rotated.getByText('1 selected', { exact: true }).waitFor();
    await rotated.close();
    const again = await invoke();
    await again.getByText('1 selected', { exact: true }).waitFor();
    await again.close();
    await options.bringToFront();
    await press('Manage vault');
    await press('Reset vault');
    await options.getByLabel('Type RESET').fill('RESET');
    await press('Erase local vault');
    await options.getByText('Local vault erased.').waitFor();
    assert.ok(await options.evaluate(async () => !Object.keys(await chrome.storage.session.get(null)).length));
    await backup(Buffer.from('{"format":1,"format":2}'), passphrase);
    await options.getByText(/Could not complete/).waitFor();
    await backup(file, passphrase);
    await options.getByText(/Choose Restore verified backup to load it/).waitFor();
    await press('Restore verified backup');
    // Restoring opens the restored profiles without asking for the passphrase again.
    await options.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    await options.getByText('Backup restored. These are its saved profiles.').waitFor();
    assert.ok(await options.evaluate(async () => Object.keys(await chrome.storage.session.get(null)).length === 1));
    await press('Lock now');
    await options.getByText('Session locked.').waitFor();
    const restored = await invoke();
    await restored.getByLabel('Passphrase', { exact: true }).fill(passphrase);
    await restored.getByRole('button', { name: 'Unlock', exact: true }).click();
    await restored.getByText('1 selected', { exact: true }).waitFor();
    assert.ok(await restored.evaluate(m => document.body.innerText.includes(m), marker));
    const button = name => restored.getByRole('button', { name, exact: true });
    const manage = () => restored.getByRole('button', { name: /^Switch profile/ }).click();
    const group = name => restored.getByRole('group', { name, exact: true });
    await manage();
    await button('Add profile').click();
    await restored.getByLabel('Profile nickname').fill('Second');
    await button('Save profile').click();
    await group('Second').getByRole('button', { name: 'Edit' }).click();
    await restored.getByLabel('Profile nickname').fill('Blank profile');
    await button('Save profile').click();
    await source.locator('#college').fill('edited@campus.example');
    await group('Blank profile').getByRole('button', { name: 'Review with this profile' }).click();
    await restored.getByText('0 selected', { exact: true }).waitFor();
    await restored.getByText('3 eligible · 1 protected · 1 skipped').waitFor();
    assert.ok(await restored.evaluate(m => !document.body.innerText.includes(m), marker));
    assert.equal(await restored.getByRole('button', { name: /^Fill / }).count(), 0);
    await manage();
    await group('Personal').getByRole('button', { name: 'Review with this profile' }).click();
    await restored.getByText('1 selected', { exact: true }).waitFor();
    // The choice was remembered for this site, so the next review skips the picker.
    await restored.reload();
    await restored.getByText('1 selected', { exact: true }).waitFor();
    await manage();
    await restored.getByRole('heading', { name: 'Choose a profile' }).waitFor();
    await restored.getByLabel('Remember my choice for this site').uncheck();
    await group('Personal').getByRole('button', { name: 'Review with this profile' }).click();
    await restored.getByText('1 selected', { exact: true }).waitFor();
    await restored.reload();
    await restored.getByRole('heading', { name: 'Choose a profile' }).waitFor();
    assert.equal(await restored.getByRole('button', { name: /^Fill / }).count(), 0);
    await group('Blank profile').getByRole('button', { name: 'Delete' }).click();
    await button('Confirm deletion').click();
    await group('Blank profile').waitFor({ state: 'detached' });
    await group('Personal').getByRole('button', { name: 'Review with this profile' }).click();
    await restored.getByText('1 selected', { exact: true }).waitFor();
    assert.ok(await restored.evaluate(m => document.body.innerText.includes(m), marker));
    await restored.close();
    // A new popup resumes without a passphrase, and opens full settings.
    const resumed = await invoke();
    await resumed.getByText('1 selected', { exact: true }).waitFor();
    const [settings] = await Promise.all([context.waitForEvent('page'),
      resumed.getByRole('button', { name: 'Settings', exact: true }).click()]);
    await resumed.getByText('Review closed', { exact: true }).waitFor();
    await resumed.close();
    const updated = crypto.randomUUID() + '@home.example';
    markers.push(updated);
    const saved = settings.getByRole('group', { name: 'Personal', exact: true });
    const openCard = saved.getByRole('button', { name: /View details/ });
    await openCard.waitFor();
    assert.equal(await settings.getByText(marker).count(), 0);
    await settings.getByRole('button', { name: 'Add profile' }).click();
    const longName = 'A'.repeat(60);
    await settings.getByLabel('Profile nickname').fill(longName);
    await settings.getByRole('button', { name: 'Save profile' }).click();
    const blank = settings.getByRole('group', { name: longName });
    await blank.waitFor();
    for (const width of [1854, 390]) {
      await settings.setViewportSize({ width, height: 930 });
      const bounds = await settings.getByRole('button', { name: /View details/ }).evaluateAll(cards =>
        cards.map(card => card.getBoundingClientRect()));
      assert.equal(bounds.length, 2);
      assert.equal(bounds[0].height, bounds[1].height);
      assert.equal(bounds[0].y === bounds[1].y, width === 1854);
      assert.ok(await settings.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await openCard.press('Enter');
    await saved.getByText(marker).waitFor();
    await settings.keyboard.press('Escape');
    await openCard.waitFor();
    assert.ok(await openCard.evaluate(card => card === document.activeElement));
    await blank.getByRole('button', { name: /View details/ }).click();
    await blank.getByText(/No saved details yet/).waitFor();
    assert.equal(await settings.getByText(marker).count(), 0);
    await blank.getByRole('button', { name: 'Delete' }).click();
    await blank.getByRole('button', { name: 'Keep profile' }).click();
    await blank.getByRole('button', { name: 'Back to profiles' }).click();
    await blank.getByRole('button', { name: /View details/ }).click();
    await blank.getByRole('button', { name: 'Delete' }).click();
    await blank.getByRole('button', { name: 'Confirm deletion' }).click();
    await blank.waitFor({ state: 'detached' });
    await settings.getByRole('button', { name: 'Vault and backup' }).click();
    await settings.getByRole('button', { name: 'Download backup' }).waitFor();
    assert.ok(await settings.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await settings.getByRole('button', { name: 'Profiles', exact: true }).click();
    await openCard.click();
    await saved.getByRole('button', { name: 'Edit' }).click();
    assert.ok(await settings.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await settings.getByLabel('Date of birth', { exact: true }).inputValue(), '2000-02-29');
    await settings.getByLabel('Personal email', { exact: true }).fill(updated);
    await settings.getByRole('button', { name: 'Save profile' }).click();
    await saved.getByText(updated).waitFor();
    assert.equal(await saved.getByText(marker).count(), 0);
    await source.goto('https://placement.example/second');
    // A takeover discards the previous view while retaining the unlock.
    const edited = await invoke();
    await settings.getByText(/This view closed when LatchFill opened/).waitFor();
    assert.equal(await settings.getByText(updated).count(), 0);
    await settings.close();
    await edited.getByText('1 selected', { exact: true }).waitFor();
    await doubleZoom(edited, 640);
    assert.ok(await edited.evaluate(([now, old]) => document.body.innerText.includes(now) &&
      !document.body.innerText.includes(old), [updated, marker]));
    await edited.getByRole('button', { name: 'Fill 1 selected' }).click();
    await edited.getByText('1 verified · 0 skipped').waitFor();
    await checkReflow(edited);
    assert.equal(await source.locator('#personal').inputValue(), updated);
    await edited.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await edited.getByText('1 restored · 0 left unchanged').waitFor();
    await edited.close();
    await source.evaluate(() => {
      document.body.innerHTML = '<form><fieldset><legend>Club membership</legend>' +
        '<label>Member reference<input id="member"></label></fieldset></form>';
    });
    async function club() {
      const page = await invoke();
      await page.getByText(/Saved profile/).waitFor();
      return page;
    }
    const chooseAnswer = page => page.getByRole('button', { name: 'Choose answer' }).click();
    const once = await club();
    await chooseAnswer(once);
    await once.getByLabel('Answer', { exact: true }).fill('CLUB042');
    await once.getByRole('button', { name: 'Fill once' }).click();
    await once.getByText('This review only').waitFor();
    assert.equal(await source.locator('#member').inputValue(), '');
    await chooseAnswer(once);
    await once.getByRole('button', { name: 'Skip' }).click();
    await once.getByText('Skipped by you.').waitFor();
    await once.close();
    const remember = await club();
    assert.equal(await remember.getByText('CLUB042').count(), 0);
    await chooseAnswer(remember);
    await remember.getByLabel('Answer', { exact: true }).fill('CLUB042');
    await remember.getByLabel('Saved detail label').fill('Club code');
    await remember.getByLabel('Remember this field on this form').check();
    await remember.getByRole('button', { name: 'Save and use' }).click();
    await remember.getByText('Saved detail · Club code').waitFor();
    assert.equal(await source.locator('#member').inputValue(), '');
    await remember.close();
    const linked = await club();
    await linked.getByText('Remembered detail · Club code').waitFor();
    assert.equal(await linked.getByLabel('Member reference').isChecked(), false);
    await linked.close();
    await source.evaluate(() => {
      document.querySelector('form').insertAdjacentHTML('beforeend', '<label>Skills<input></label>');
    });
    const different = await club();
    assert.equal(await different.getByText('CLUB042').count(), 0);
    await different.getByRole('button', { name: 'Switch profile' }).click();
    await different.getByRole('button', { name: 'Forget mapping' }).click();
    await different.getByRole('button', { name: 'Forget mapping' }).waitFor({ state: 'detached' });
    await different.close();
    await source.evaluate(() => document.querySelector('form > label').remove());
    const revoked = await club();
    assert.equal(await revoked.getByText('CLUB042').count(), 0);
    await revoked.close();
    // A typed answer can be saved to its own place in the profile. Buttons and
    // number boxes take saved details, start unticked and never submit the page.
    await source.evaluate(() => {
      window.submitted = 0;
      document.body.innerHTML = '<form><label>First name<input id="first"></label><label>Notice period<input id="notice"></label>' +
        '<label>Graduation year<input id="year" type="number"></label>' +
        '<fieldset><legend>Willing to relocate?</legend><label><input type="radio" name="move" value="y">Yes</label>' +
        '<label><input type="radio" name="move" value="n">No</label></fieldset><button>Apply</button></form>';
      document.querySelector('form').addEventListener('submit', event => { event.preventDefault(); window.submitted++; });
    });
    const answered = await club();
    const edit = async (label, value, action) => {
      await answered.locator('.row').filter({ hasText: label }).getByRole('button', { name: /^(Enter once|Choose answer)$/ }).click();
      await answered.getByLabel('Answer', { exact: true }).fill(value);
      if (action === 'Save and use') assert.equal(await answered.getByLabel('Saved detail label').inputValue(), label);
      await answered.getByRole('button', { name: action }).click();
      await answered.getByRole('heading', { name: 'Review answers' }).waitFor();
    };
    await edit('First name', 'Rowan', 'Save to profile and use');
    await answered.getByText('Saved in your profile · First name').waitFor();
    await edit('Notice period', '30 days', 'Save and use');
    await answered.close();
    const later = await club();
    await later.getByText('First name from this profile.').waitFor();
    await later.getByText('Saved detail · Notice period. Confirm.').waitFor();
    assert.equal(await later.getByRole('checkbox', { name: 'Notice period' }).isChecked(), false);
    assert.ok(await later.getByRole('checkbox', { name: 'Willing to relocate?' }).isDisabled());
    await later.getByRole('button', { name: 'Settings', exact: true }).click();
    await later.close();
    const extras = context.pages().find(p => p.url().includes('options.html') && p !== options);
    const mine = extras.getByRole('group', { name: 'Personal', exact: true });
    await mine.getByRole('button', { name: /View details/ }).click();
    await mine.getByText('Rowan', { exact: true }).waitFor();
    await mine.getByRole('button', { name: 'Edit' }).click();
    await extras.getByRole('button', { name: 'Add custom detail' }).click();
    await extras.getByLabel('Custom label').last().fill('Willing to relocate');
    await extras.getByLabel('Custom answer').last().fill('Yes');
    await extras.getByRole('button', { name: 'Save profile' }).click();
    await mine.getByText('Willing to relocate').waitFor();
    // A second degree and a long answer, then a copy with its own identity.
    await mine.getByRole('button', { name: 'Edit' }).click();
    await extras.getByLabel('Student', { exact: true }).check();
    await extras.locator('details.module').filter({ hasText: 'Education' }).locator('summary').click();
    await extras.getByLabel('Institution', { exact: true }).fill('Main University');
    await extras.getByRole('button', { name: 'Add degree' }).click();
    await extras.getByLabel('Other institution').fill('First College');
    await extras.getByLabel('Other graduation year').fill('20');
    await extras.getByRole('button', { name: 'Add long answer' }).click();
    await extras.getByLabel('Question', { exact: true }).fill('Tell us about yourself');
    await extras.getByLabel('Long answer', { exact: true }).fill('I build maps.\nI like tides.');
    await extras.getByRole('button', { name: 'Save profile' }).click();
    await extras.getByRole('alert').getByText(/graduation year of each degree/).waitFor();
    await extras.getByLabel('Other graduation year').fill('2020');
    await extras.getByRole('button', { name: 'Save profile' }).click();
    await mine.getByText('First College · 2020').waitFor();
    await mine.getByRole('button', { name: 'Duplicate' }).click();
    const copy = extras.getByRole('group', { name: 'Personal copy', exact: true });
    await copy.getByText('First College · 2020').waitFor();
    await copy.getByRole('button', { name: 'Delete' }).click();
    await copy.getByRole('button', { name: 'Confirm deletion' }).click();
    await copy.waitFor({ state: 'detached' });
    // The shortcut is shown where Chrome assigned one, and always changeable.
    await extras.getByRole('button', { name: /^(Change|Set a) shortcut$/ }).waitFor();
    assert.equal((await extras.evaluate(() => chrome.commands.getAll())).filter(c => c.name === '_execute_action').length, 1);
    // The reminder shows without a recent backup, waits when asked, and stops after one.
    const reminder = extras.getByRole('note').filter({ hasText: 'backup' });
    const reminded = (record) => extras.evaluate(async change => {
      const { backupReminder } = await chrome.storage.local.get('backupReminder');
      await chrome.storage.local.set({ backupReminder: { ...backupReminder, ...change } });
    }, record).then(() => extras.reload()).then(() => extras.getByRole('heading', { name: 'Saved profiles' }).waitFor());
    assert.equal(await reminder.count(), 0);
    await reminded({ made: Date.now() - 40 * 86_400_000 });
    await reminder.getByText(/over a month old/).waitFor();
    await reminder.getByRole('button', { name: 'Remind me later' }).click();
    await reminder.waitFor({ state: 'detached' });
    await extras.reload();
    await extras.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    await extras.waitForTimeout(150);
    assert.equal(await reminder.count(), 0);
    await reminded({ later: 0, vault: 'another' });
    await reminder.getByText(/exist only in this browser/).waitFor();
    assert.ok(!JSON.stringify(await extras.evaluate(() => chrome.storage.local.get(null))).includes(updated));
    await reminder.getByRole('button', { name: 'Back up' }).click();
    const [saving] = await Promise.all([extras.waitForEvent('download'), extras.getByRole('button', { name: 'Download backup' }).click()]);
    await saving.path();
    await extras.getByRole('button', { name: 'Profiles', exact: true }).click();
    await extras.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    await extras.waitForTimeout(150);
    assert.equal(await reminder.count(), 0);
    await extras.close();
    const buttons = await club();
    await buttons.getByRole('checkbox', { name: 'Willing to relocate?' }).check();
    await buttons.getByRole('checkbox', { name: 'Notice period' }).check();
    await buttons.getByRole('button', { name: 'Fill 3 selected' }).click();
    await buttons.getByText('3 verified · 0 skipped').waitFor();
    const state = () => source.evaluate(() => [document.querySelector('#first').value, document.querySelector('#notice').value,
      document.querySelector('#year').value, document.querySelector('[name=move]:checked')?.value, window.submitted]);
    assert.deepEqual(await state(), ['Rowan', '30 days', '', 'y', 0]);
    await buttons.getByText('Undo cannot clear chosen buttons.', { exact: false }).waitFor();
    await buttons.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await buttons.getByText('2 restored · 1 left unchanged').waitFor();
    assert.deepEqual(await state(), ['', '', '', 'y', 0]);
    await buttons.close();
    // Editing a saved detail replaces it instead of adding a second one.
    const revised = await club();
    await revised.locator('.row').filter({ hasText: 'Notice period' }).getByRole('button', { name: 'Choose answer' }).click();
    assert.equal(await revised.getByLabel('Answer', { exact: true }).inputValue(), '30 days');
    await revised.getByLabel('Answer', { exact: true }).fill('45 days');
    await revised.getByRole('button', { name: 'Replace in profile and use' }).click();
    await revised.getByText('Saved in your profile · Notice period').waitFor();
    await revised.close();
    const replacedDetail = await club();
    await replacedDetail.getByText('45 days', { exact: true }).waitFor();
    assert.equal(await replacedDetail.getByText('30 days', { exact: true }).count(), 0);
    await replacedDetail.close();
    // Several institutions are offered as a choice, and a long answer keeps its lines.
    await source.evaluate(() => {
      document.body.innerHTML = '<form><label>College name<input id="college"></label>' +
        '<label for="about">Tell us about yourself</label><textarea id="about"></textarea></form>';
    });
    const longer = await club();
    await longer.getByText('0 selected', { exact: true }).waitFor();
    await longer.getByLabel('Choose source for College name').selectOption('Other 1');
    await longer.getByRole('checkbox', { name: 'College name' }).check();
    await longer.getByRole('checkbox', { name: 'Tell us about yourself' }).check();
    await longer.getByRole('button', { name: 'Fill 2 selected' }).click();
    await longer.getByText('2 verified · 0 skipped').waitFor();
    assert.deepEqual(await source.evaluate(() => [document.querySelector('#college').value, document.querySelector('#about').value]),
      ['First College', 'I build maps.\nI like tides.']);
    await longer.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await longer.getByText('2 restored · 0 left unchanged').waitFor();
    await longer.close();
    // Simulate loss of the memory-only session while preserving IndexedDB.
    await options.evaluate(() => chrome.storage.session.clear());
    const locked = await invoke();
    await locked.getByLabel('Passphrase', { exact: true }).waitFor();
    await locked.close();
    await source.goto('https://placement.example/second');
    const userData = await mkdtemp(join(tmpdir(), 'latchfill-restart-'));
    const launch = () => chromium.launchPersistentContext(userData, {
      executablePath: process.env.CHROMIUM_PATH, channel: 'chromium',
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension,
        '--host-resolver-rules=MAP * ~NOTFOUND'],
    });
    let clean = await launch();
    try {
      clean.setDefaultTimeout(8000);
      const manager = await installedOptions(clean);
      await manager.getByRole('button', { name: 'Skip for now' }).click();
      // With nothing saved, settings opens setup directly.
      await manager.goto(new URL('options.html', base).href);
      await manager.getByRole('heading', { name: 'Set up your profile' }).waitFor();
      await manager.getByRole('button', { name: 'Vault and backup', exact: true }).click();
      await manager.getByLabel('Backup file').setInputFiles({
        name: 'test.json', mimeType: 'application/json', buffer: file,
      });
      await manager.getByLabel('Backup passphrase').fill(passphrase);
      await manager.getByRole('button', { name: 'Verify backup' }).click();
      await manager.getByRole('button', { name: 'Restore verified backup' }).click();
      await manager.getByRole('heading', { name: 'Saved profiles' }).waitFor();
      await manager.getByText('Backup restored. These are its saved profiles.').waitFor();
      const profilesUrl = new URL('options.html#profiles', base).href;
      await manager.reload();
      await manager.getByRole('heading', { name: 'Saved profiles' }).waitFor();
      await clean.close();
      clean = await launch();
      clean.setDefaultTimeout(8000);
      // A locked vault opens on the passphrase form, without an extra click.
      const afterQuit = await clean.newPage();
      await afterQuit.goto(profilesUrl.replace('#profiles', ''));
      await afterQuit.getByRole('heading', { name: 'Unlock your vault' }).waitFor();
      assert.ok(await afterQuit.evaluate(async () => !Object.keys(await chrome.storage.session.get(null)).length));
      await afterQuit.reload();
      await afterQuit.getByRole('heading', { name: 'Unlock your vault' }).waitFor();
      await afterQuit.getByLabel('Passphrase', { exact: true }).fill(passphrase);
      await afterQuit.getByRole('button', { name: 'Unlock', exact: true }).click();
      await afterQuit.getByRole('heading', { name: 'Saved profiles' }).waitFor();
      await afterQuit.reload();
      await afterQuit.getByRole('heading', { name: 'Saved profiles' }).waitFor();
    } finally {
      await clean.close();
      await rm(userData, { recursive: true, force: true });
    }
  }
  await source.evaluate(() => {
    document.querySelector('#college').value = 'occupied';
    document.querySelector('#personal').disabled = true;
    document.querySelector('#four').parentElement.style.opacity = '0';
    document.querySelector('label[for=aggregate]').textContent = 'x'.repeat(161);
    document.body.appendChild(document.createElement('iframe')).srcdoc =
      '<label>College email<input type=email></label>';
  });
  const refused = await invoke();
  if (!practice) await refused.getByRole("button", { name: "Back" }).click();
  await refused.getByText('0 eligible · 1 protected · 4 skipped').waitFor();
  assert.equal(await refused.getByText('occupied').count(), 0);
  await refused.close();
  if (practice) {
    const reset = async () => {
      await source.goto('https://placement.example/practice');
      await source.evaluate(() => {
        window.submitted = 0;
        document.addEventListener('submit', event => {
          event.preventDefault();
          window.submitted++;
        });
      });
      const page = await invoke();
      await page.getByRole('button', { name: 'Fill 3 selected' }).waitFor();
      return page;
    };
    const values = () => source.locator('input').evaluateAll(nodes => nodes.map(node => node.value));
    const fill = page => page.getByRole('button', { name: /^Fill / }).click();
    const approved = await reset();
    await fill(approved);
    await approved.getByText('3 verified · 0 skipped').waitFor();
    assert.deepEqual(await values(), ['mira@campus.example', 'mira@home.example', '8.68', '', '']);
    assert.equal(await source.evaluate(() => window.submitted), 0);
    assert.equal(await approved.getByRole('button', { name: /^Fill / }).count(), 0);
    await source.locator('#personal').fill('edited@home.example');
    await approved.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await approved.getByText('2 restored · 1 left unchanged').waitFor();
    assert.deepEqual(await values(), ['', 'edited@home.example', '', '', '']);
    assert.equal(await source.evaluate(() => window.submitted), 0);
    await approved.close();
    // A general email or city with multiple sources requires an explicit
    // choice. The value still needs its own checkbox and final approval.
    await source.evaluate(() => {
      document.body.innerHTML = '<form><label>Address Level 2: <input autocomplete="address-level2"></label>' +
        '<label>Email: <input type="email" autocomplete="email"></label>' +
        '<label>Country (2-digit abbreviation): <input autocomplete="country" maxlength="2"></label>' +
        '<label>streetAddress: <textarea autocomplete="street-address"></textarea></label>' +
        '<label>Address Level 1: <input autocomplete="address-level2"></label>' +
        '<label>OTP<input autocomplete="one-time-code"></label></form>';
    });
    const demo = await invoke();
    await demo.getByText('5 eligible · 1 protected · 0 skipped').waitFor();
    await demo.getByText('0 selected', { exact: true }).waitFor();
    assert.equal(await demo.getByText('On site').count(), 1);
    assert.equal(await demo.locator('.row').filter({ hasText: 'Address Level 1' }).locator('button,select').count(), 0);
    await demo.getByLabel('Hide answers').check();
    const email = demo.getByLabel('Choose source for Email:');
    await email.selectOption('College email');
    await demo.getByLabel('Choose source for Address Level 2:').selectOption('Permanent city');
    assert.ok(!(await demo.locator('.rows').textContent()).includes('mira@'));
    await demo.getByLabel('Hide answers').uncheck();
    await demo.getByText('0 selected', { exact: true }).waitFor();
    await demo.getByRole('checkbox', { name: 'Email:' }).check();
    await email.selectOption('Personal email');
    await demo.getByText('0 selected', { exact: true }).waitFor();
    await demo.locator('.row').filter({ hasText: 'Country' }).getByRole('button', { name: 'Enter once' }).click();
    await demo.getByLabel('Two-letter country code').fill('ZZ');
    assert.ok(await demo.getByRole('button', { name: 'Fill once' }).isDisabled());
    await demo.getByLabel('Two-letter country code').fill('in');
    await demo.getByRole('button', { name: 'Fill once' }).click();
    await demo.locator('.row').filter({ hasText: 'streetAddress' }).getByRole('button', { name: 'Enter once' }).click();
    await demo.getByLabel('Answer', { exact: true }).fill('1 Test Road');
    await demo.getByRole('button', { name: 'Fill once' }).click();
    await demo.getByRole('button', { name: 'Select all available (4)' }).click();
    assert.deepEqual(await values(), Array(5).fill(''));
    assert.equal(await source.locator('textarea').inputValue(), '');
    await fill(demo);
    await demo.getByText('4 verified · 0 skipped').waitFor();
    assert.deepEqual(await values(), ['Patna', 'mira@home.example', 'IN', '', '']);
    assert.equal(await source.locator('textarea').inputValue(), '1 Test Road');
    await demo.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await demo.getByText('4 restored · 0 left unchanged').waitFor();
    assert.deepEqual(await values(), Array(5).fill(''));
    assert.equal(await source.locator('textarea').inputValue(), '');
    assert.equal(await source.evaluate(() => window.submitted), 0);
    await demo.close();


    const retyped = await reset();
    await fill(retyped);
    await retyped.getByText('3 verified · 0 skipped').waitFor();
    await source.locator('#college').fill('');
    await source.locator('#college').fill('mira@campus.example');
    await source.evaluate(() => {
      const input = document.querySelector('#four');
      input.replaceWith(input.cloneNode());
    });
    await retyped.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await retyped.getByText('1 restored · 2 left unchanged').waitFor();
    assert.deepEqual(await values(), ['mira@campus.example', '', '8.68', '', '']);
    await retyped.close();

    const changed = await reset();
    await changed.getByLabel('Personal email').uncheck();
    await source.evaluate(() => {
      const input = document.querySelector('#college');
      input.replaceWith(input.cloneNode());
      document.querySelector('#four').value = 'edited';
    });
    await fill(changed);
    await changed.getByText(/0 verified · 2 skipped/).waitFor();
    assert.deepEqual(await values(), ['', '', 'edited', '', '']);
    await changed.close();

    const lost = await reset();
    await source.evaluate(() => {
      document.querySelector('#college').addEventListener('input', e => { e.target.value = ''; });
    });
    await fill(lost);
    await lost.getByText(/Unverified write/).waitFor();
    assert.deepEqual(await values(), Array(5).fill(''));
    await lost.close();
    const keyboard = await reset();
    await doubleZoom(keyboard);
    await keyboard.keyboard.press('Tab');
    assert.equal(await keyboard.evaluate(() => document.activeElement?.textContent), 'Profile settings');
    await keyboard.keyboard.press('Tab');
    await keyboard.keyboard.press('Space');
    assert.equal(await keyboard.getByLabel('Hide answers').isChecked(), true);
    assert.equal(await keyboard.getByText('8.68', { exact: true }).count(), 0);
    await tabTo(keyboard, 'Reveal CGPA through semester 4');
    await keyboard.keyboard.press('Enter');
    await keyboard.getByText('8.68').waitFor();
    await keyboard.getByRole('button', { name: 'Hide CGPA through semester 4' }).waitFor();
    await tabTo(keyboard, 'Fill 3 selected');
    await keyboard.keyboard.press('Enter');
    await keyboard.getByText('3 verified · 0 skipped').waitFor();
    await checkReflow(keyboard);
    await tabTo(keyboard, 'Undo unchanged fields');
    await keyboard.keyboard.press('Enter');
    await keyboard.getByText('3 restored · 0 left unchanged').waitFor();
    await keyboard.close();
    const cancel = await reset();
    await doubleZoom(cancel, 640);
    await tabTo(cancel, 'Cancel');
    await Promise.all([cancel.waitForEvent('close'),
      cancel.keyboard.press('Enter').catch(e => { if (!cancel.isClosed()) throw e; })]);
    assert.deepEqual(await values(), Array(5).fill(''));
    const controls = await readFile('fixtures/controls.html', 'utf8');
    await source.route('https://placement.example/controls', route =>
      route.fulfill({ contentType: 'text/html', body: controls }));
    await source.goto('https://placement.example/controls');
    const native = await invoke();
    await native.getByText('1 selected', { exact: true }).waitFor();
    assert.equal(await native.getByLabel('Date of birth', { exact: true }).isChecked(), false);
    await native.getByLabel('Date of birth', { exact: true }).check();
    await native.getByLabel('Skills', { exact: true }).check();
    await fill(native);
    await native.getByText('3 verified · 0 skipped').waitFor();
    const nativeValues = () => source.locator('select,textarea,input').evaluateAll(nodes => nodes.map(n => n.value));
    assert.deepEqual(await nativeValues(), ['b', 'Testing', '2000-02-29', '']);
    await native.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await native.getByText('3 restored · 0 left unchanged').waitFor();
    assert.deepEqual(await nativeValues(), ['', '', '', '']);
    await native.close();
    const replaced = await invoke();
    await replaced.getByText('1 selected', { exact: true }).waitFor();
    await source.evaluate(() => {
      const item = document.querySelector('option[value=b]');
      item.replaceWith(item.cloneNode(true));
    });
    await fill(replaced);
    await replaced.getByText(/0 verified · 1 skipped/).waitFor();
    assert.equal(await source.locator('#year').inputValue(), '');
    await replaced.close();
    await source.evaluate(() => document.querySelector('select').add(new Option('2028', 'd')));
    const duplicate = await invoke();
    await duplicate.getByText('0 selected', { exact: true }).waitFor();
    await duplicate.close();
    await source.evaluate(() => {
      document.body.innerHTML = '<form><fieldset><legend>Date of birth</legend>' +
        '<label>Day<select name="dobDay"><option value="">DD</option><option>29</option></select></label>' +
        '<label for="dob-month">Month</label><select id="dob-month" autocomplete="bday-month">' +
        '<option value="">Select month</option><option value="2">February</option></select>' +
        '<label>Year<select name="birth_year"><option value="">Year</option></select></label>' +
        '</fieldset><label>Guardian birth year<select><option value="">Year</option><option>2000</option></select></label></form>';
      const year = document.querySelector('[name=birth_year]');
      for (let i = 2026; i >= 1900; i--) year.add(new Option(String(i)));
    });
    const birth = await invoke();
    await birth.getByText('3 eligible · 1 protected · 0 skipped').waitFor();
    await birth.getByText('0 selected', { exact: true }).waitFor();
    for (const label of ['Day', 'Month', 'Year']) await birth.getByLabel(label, { exact: true }).check();
    assert.deepEqual(await nativeValues(), ['', '', '', '']);
    await fill(birth);
    await birth.getByText('3 verified · 0 skipped').waitFor();
    assert.deepEqual(await nativeValues(), ['29', '2', '2000', '']);
    await birth.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await birth.getByText('3 restored · 0 left unchanged').waitFor();
    assert.deepEqual(await nativeValues(), ['', '', '', '']);
    await birth.close();
    await source.evaluate(() => document.querySelector('#dob-month').add(new Option('02', 'alt')));
    const ambiguousMonth = await invoke();
    await ambiguousMonth.getByText('0 selected', { exact: true }).waitFor();
    assert.ok(await ambiguousMonth.getByLabel('Month', { exact: true }).isDisabled());
    await ambiguousMonth.close();
    await source.evaluate(() => {
      document.body.innerHTML = '<form><label>College email<input hidden></label>' +
        '<label>Personal email<input readonly></label>' +
        '<label>Reference<input autocomplete="one-time-code"></label>' +
        '<fieldset><legend>Payment</legend><label>Full name<input></label></fieldset>' +
        '<label for="markup"></label><input id="markup"></form>';
      document.querySelector('[for=markup]').textContent = '<img src=x onerror=alert(1)>';
    });
    const deceptive = await invoke();
    await deceptive.getByText('1 eligible · 2 protected · 2 skipped').waitFor();
    await deceptive.getByText('<img src=x onerror=alert(1)>').waitFor();
    // Untrusted label markup must never create an image. Only the packaged logo is present.
    assert.deepEqual(await deceptive.locator('img').evaluateAll(images => images.map(image => image.src)),
      [new URL('icons/48.png', base).href]);
    assert.equal(await deceptive.getByRole('button', { name: /^Fill / }).count(), 0);
    await deceptive.close();
    await source.evaluate(() => {
      document.body.innerHTML = '<form><label>Personal email<input type=email></label><button>Sign in</button></form>';
    });
    const signIn = await invoke();
    await signIn.getByText('0 eligible · 1 protected · 0 skipped').waitFor();
    await signIn.close();

    // Contact and address fields can be reviewed in a form with card fields
    // (owner decision 2026-12-21). They start unchecked. Credentials, card
    // controls and fields under a card heading remain protected.
    async function mixedForm(change = () => {}) {
      await source.evaluate(() => {
        document.body.innerHTML = '<h2>Address form</h2><form id="mixed">' +
          '<label>Full name<input autocomplete="name"></label>' +
          '<label>College email<input autocomplete="email"></label>' +
          '<label>First name<input autocomplete="family-name"></label>' +
          '<h3>Credit Card</h3><label>Full name<input autocomplete="cc-name"></label>' +
          '<label>Card number<input autocomplete="cc-number"></label>' +
          '<label>Personal email<input autocomplete="email"></label>' +
          '<button type="submit">Submit</button></form>' +
          '<h2>Login form</h2><form><label>Email<input autocomplete="email"></label>' +
          '<label>Password<input type="password"></label></form>';
        window.submitted = 0;
        document.addEventListener('submit', event => {
          event.preventDefault();
          window.submitted++;
        });
      });
      await source.evaluate(change);
      return invoke();
    }
    const mixed = await mixedForm();
    await mixed.getByText('3 eligible · 5 protected · 0 skipped').waitFor();
    await mixed.getByText('0 selected', { exact: true }).waitFor();
    await mixed.getByText(/This form also contains payment fields/i).waitFor();
    assert.ok(await mixed.getByRole('checkbox', { name: 'First name' }).isDisabled());
    await mixed.getByRole('checkbox', { name: 'Full name' }).check();
    await mixed.getByRole('checkbox', { name: 'College email' }).check();
    assert.deepEqual(await values(), Array(8).fill(''));
    await fill(mixed);
    await mixed.getByText('2 verified · 0 skipped').waitFor();
    assert.deepEqual(await values(), ['Practice Applicant', 'mira@campus.example', '', '', '', '', '', '']);
    assert.equal(await source.evaluate(() => window.submitted), 0);
    await mixed.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await mixed.getByText('2 restored · 0 left unchanged').waitFor();
    assert.deepEqual(await values(), Array(8).fill(''));
    await mixed.close();

    // The layout around the card fields no longer matters. Every suggestion
    // still starts unchecked, and a field under a hidden card heading stays protected.
    for (const [change, stats] of [
      [() => { document.querySelector('h2').textContent = 'Form'; }, '3 eligible · 5 protected · 0 skipped'],
      [() => { document.querySelector('h3').remove(); }, '4 eligible · 4 protected · 0 skipped'],
      [() => { document.querySelector('h3').style.opacity = '0'; }, '3 eligible · 5 protected · 0 skipped'],
      [() => { document.querySelector('#mixed').prepend(document.querySelector('[autocomplete="cc-name"]').closest('label')); },
        '3 eligible · 5 protected · 0 skipped'],
      [() => { document.body.insertAdjacentHTML('beforeend', '<input autocomplete="cc-csc" form="mixed">'); },
        '3 eligible · 6 protected · 0 skipped'],
    ]) {
      const loose = await mixedForm(change);
      await loose.getByText(stats).waitFor();
      await loose.getByText('0 selected', { exact: true }).waitFor();
      await loose.getByText(/This form also contains payment fields/i).waitFor();
      await loose.close();
    }
    // A password or sign-in button protects the whole form, inside it or
    // linked to it from elsewhere with the form attribute.
    const credentialMixed = [
      () => { document.querySelector('#mixed').insertAdjacentHTML('beforeend', '<input type="password">'); },
      () => { document.body.insertAdjacentHTML('beforeend', '<input type="password" form="mixed">'); },
      () => { document.body.insertAdjacentHTML('beforeend', '<button form="mixed">Sign in</button>'); },
    ];
    for (const change of credentialMixed) {
      const rejected = await mixedForm(change);
      await rejected.getByText(/^0 eligible/).waitFor();
      assert.equal(await rejected.getByRole('button', { name: /^Fill / }).count(), 0);
      await rejected.close();
    }
    // A newly inserted credential or a different address scope invalidates
    // an approval, even when the reviewed control itself did not change.
    for (const [change, count] of [
      [() => document.querySelector('#mixed').insertAdjacentHTML('beforeend', '<input type="password">'), 9],
      [() => document.body.insertAdjacentHTML('beforeend', '<input type="password" form="mixed">'), 9],
      [() => { document.querySelector('h2').textContent = 'Shipping address'; }, 8],
      [() => { document.querySelector('h2').textContent = 'Child details'; }, 8],
    ]) {
      const changedMixed = await mixedForm();
      await changedMixed.getByText('3 eligible · 5 protected · 0 skipped').waitFor();
      await changedMixed.getByRole('checkbox', { name: 'Full name' }).check();
      await source.evaluate(change);
      await fill(changedMixed);
      await changedMixed.getByText('0 verified · 1 skipped', { exact: false }).waitFor();
      assert.deepEqual(await values(), Array(count).fill(''));
      await changedMixed.close();
    }

    // Another person's section. A static "Child details" or "Supervisor details"
    // heading offers nothing. Changing the heading after preview, even to a
    // name that is not protected, stops every write.
    async function personForm(heading) {
      await source.evaluate(heading => {
        document.body.innerHTML = '<form><h2></h2><label>Full name<input></label>' +
          '<label>Personal email<input type="email"></label></form>';
        document.querySelector('h2').textContent = heading;
      }, heading);
      return invoke();
    }
    for (const heading of ['Child details', 'Supervisor details']) {
      const other = await personForm(heading);
      await other.getByText('0 eligible · 2 protected · 0 skipped').waitFor();
      assert.equal(await other.getByRole('button', { name: /^Fill / }).count(), 0);
      await other.close();
    }
    for (const next of ['Child details', "Dev's details"]) {
      const applicant = await personForm('Applicant details');
      await applicant.getByText('2 eligible · 0 protected · 0 skipped').waitFor();
      for (const name of ['Full name', 'Personal email']) await applicant.getByRole('checkbox', { name }).check();
      await source.evaluate(next => { document.querySelector('h2').textContent = next; }, next);
      await fill(applicant);
      await applicant.getByText(/^0 verified/).waitFor();
      assert.deepEqual(await values(), ['', '']);
      await applicant.close();
    }

    // Text styled as a heading follows the same rules. An unfamiliar section
    // keeps the answer available but unchecked, with the wording shown.
    await source.evaluate(() => {
      document.body.innerHTML = '<form><div id="styled" style="font-weight:700">Passenger 2</div>' +
        '<label>Full name<input></label></form>';
    });
    const passenger = await invoke();
    await passenger.getByText('1 eligible · 0 protected · 0 skipped').waitFor();
    await passenger.getByText('0 selected', { exact: true }).waitFor();
    await passenger.getByText('Check who “Passenger 2” asks about.', { exact: false }).waitFor();
    await passenger.getByRole('checkbox', { name: 'Full name' }).check();
    await source.evaluate(() => { document.querySelector('#styled').textContent = 'Passenger 3'; });
    await fill(passenger);
    await passenger.getByText(/^0 verified/).waitFor();
    assert.deepEqual(await values(), ['']);
    await passenger.close();

    // Labels sit in a plain text cell beside each input, and a separate column
    // holds a passphrase. Contact fields may be suggested but start unchecked.
    const sidelabels = await readFile('fixtures/sidelabels.html', 'utf8');
    await source.route('https://placement.example/sidelabels', route =>
      route.fulfill({ contentType: 'text/html', body: sidelabels }));
    const side = async (change = () => {}) => {
      await source.goto('https://placement.example/sidelabels');
      await source.evaluate(change);
      return invoke();
    };
    const beside = await side();
    await beside.getByText('3 eligible · 3 protected · 0 skipped').waitFor();
    await beside.getByText('0 selected', { exact: true }).waitFor();
    assert.equal(await beside.locator('small', { hasText: 'Confirm the adjacent label.' }).count(), 2);
    assert.equal(await beside.getByLabel('City', { exact: true }).isDisabled(), true);
    // Select all available picks every row with an answer, never one without.
    await beside.getByRole('button', { name: 'Select all available (2)' }).click();
    await beside.getByText('2 selected', { exact: true }).waitFor();
    assert.equal(await beside.getByLabel('City', { exact: true }).isChecked(), false);
    await beside.getByRole('button', { name: 'Clear selection' }).click();
    await beside.getByText('0 selected', { exact: true }).waitFor();
    await beside.getByLabel('Full name', { exact: true }).check();
    await beside.getByRole('button', { name: 'Select all available (2)' }).click();
    await beside.getByText('2 selected', { exact: true }).waitFor();
    await fill(beside);
    await beside.getByText('2 verified · 0 skipped').waitFor();
    assert.deepEqual(await values(), ['Practice Applicant', 'mira@home.example', '', '', '', '']);
    await beside.close();
    const refusals = [
      // A button, an action URL, sensitive text or a credential in the same
      // column keeps every field in the form protected.
      [() => document.querySelector('form').insertAdjacentHTML('beforeend',
        '<button type="button">Next</button>'), '0 eligible · 6 protected · 0 skipped'],
      [() => document.querySelector('form').setAttribute('action', '/next'), '0 eligible · 6 protected · 0 skipped'],
      [() => { document.querySelector('#third > div').textContent = 'User name'; },
        '0 eligible · 6 protected · 0 skipped'],
      [() => document.querySelector('#contact').append(document.querySelector('#repeat').closest('.row')),
        '0 eligible · 6 protected · 0 skipped'],
      // A label after its input is ambiguous, so only that field is skipped.
      [() => { const row = document.querySelector('#third'); row.append(row.firstElementChild); },
        '2 eligible · 3 protected · 1 skipped'],
    ];
    for (const [change, counts] of refusals) {
      const page = await side(change);
      await page.getByText(counts).waitFor();
      assert.equal(await page.getByRole('button', { name: /^Fill / }).count(), 0);
      await page.close();
    }
    const table = await side(() => {
      document.body.innerHTML = '<form><table><tr><td>Personal email</td>' +
        '<td><input type="email"></td></tr></table></form>';
    });
    await table.getByText('1 eligible · 0 protected · 0 skipped').waitFor();
    await table.getByText('0 selected', { exact: true }).waitFor();
    await table.close();
    assert.deepEqual(await values(), ['']);

    // Without a label element, an aria-label or placeholder names the field.
    // That is weak evidence, so answers start unchecked. Search boxes are left
    // out, a protected placeholder stays protected, and a fax field is not 2FA.
    const unlabelled = await side(() => {
      document.body.innerHTML = '<form><input placeholder="Full name">' +
        '<input type="email" aria-label="Personal email" placeholder="Your personal email">' +
        '<input placeholder="Search" name="q"><input placeholder="Card number">' +
        '<label>Fax<input name="22faxphone"></label></form>';
    });
    await unlabelled.getByText('3 eligible · 1 protected · 1 skipped').waitFor();
    await unlabelled.getByText('0 selected', { exact: true }).waitFor();
    await unlabelled.locator('small', { hasText: 'Its only label is placeholder text.' }).waitFor();
    await unlabelled.locator('small', { hasText: 'It has no visible label.' }).waitFor();
    await unlabelled.getByRole('button', { name: 'Select all available (2)' }).click();
    await fill(unlabelled);
    await unlabelled.getByText('2 verified · 0 skipped').waitFor();
    assert.deepEqual(await values(), ['Practice Applicant', 'mira@home.example', '', '', '']);
    await unlabelled.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await unlabelled.getByText('2 restored · 0 left unchanged').waitFor();
    assert.deepEqual(await values(), ['', '', '', '', '']);
    await unlabelled.close();

    // Discard a real receipt in the harness only. Never add a production test hook.
    const lostReceipt = await reset();
    await lostReceipt.evaluate(() => {
      const inject = chrome.scripting.executeScript.bind(chrome.scripting);
      chrome.scripting.executeScript = async request => {
        const result = await inject(request);
        if (request.args?.[2]?.op === 'apply') {
          window.replayed = (await inject(request))[0].result;
          throw Error('Simulated missing receipt');
        }
        return result;
      };
    });
    await fill(lostReceipt);
    await lostReceipt.getByText(/Unverified write/).waitFor();
    assert.equal(await lostReceipt.evaluate(() => window.replayed), 'skipped');
    assert.deepEqual(await values(), ['mira@campus.example', '', '', '', '']);
    await lostReceipt.close();

    const subset = await reset();
    await subset.getByLabel('College email').uncheck();
    await fill(subset);
    await subset.getByText('2 verified · 0 skipped').waitFor();
    assert.deepEqual(await values(), ['', 'mira@home.example', '8.68', '', '']);
    await subset.close();
    const cancelling = await reset();
    await cancelling.evaluate(() => {
      const inject = chrome.scripting.executeScript.bind(chrome.scripting);
      chrome.scripting.executeScript = async request => {
        const receipt = await inject(request);
        if (request.args?.[2]?.op === 'apply') {
          window.received = true;
          await new Promise(resolve => { window.resume = resolve; });
        }
        return receipt;
      };
    });
    await fill(cancelling);
    await cancelling.waitForFunction(() => window.received);
    await cancelling.evaluate(() => {
      const later = Date.now() + 121000;
      Date.now = () => later;
      window.dispatchEvent(new Event('focus'));
      window.resume();
    });
    await cancelling.getByText('Review expired').waitFor();
    assert.deepEqual(await values(), ['mira@campus.example', '', '', '', '']);
    await cancelling.close();
    const sleeping = await reset();
    const targets = await browserSession.send('Target.getTargets');
    const background = targets.targetInfos.find(t => t.type === 'service_worker' && t.url === worker.url());
    assert.ok(background, 'Expected a worker target before shutdown');
    if (background) {
      await browserSession.send('Target.closeTarget', { targetId: background.targetId });
      await sleeping.waitForTimeout(250);
      const after = await browserSession.send('Target.getTargets');
      assert.ok(!after.targetInfos.some(t => t.targetId === background.targetId));
    }
    await fill(sleeping);
    await sleeping.getByText('3 verified · 0 skipped').waitFor();
    await sleeping.close();
    const interrupted = await reset();
    const secondWrite = source.waitForEvent('console', entry => entry.text() === 'second-write');
    await source.evaluate(() => {
      document.querySelector('#personal').addEventListener('input', () => console.info('second-write'));
    });
    await fill(interrupted);
    await secondWrite;
    await source.close();
    await interrupted.getByText('Review expired').waitFor();
    await interrupted.getByText(/1 verified\./).waitFor();
    const replacement = await context.newPage();
    await replacement.route('https://placement.example/**', route =>
      route.fulfill({ contentType: 'text/html', body: fixture }));
    await replacement.goto('https://placement.example/practice');
    await replacement.waitForTimeout(300);
    assert.deepEqual(await replacement.locator('input').evaluateAll(nodes =>
      nodes.map(n => n.value)), Array(5).fill(''));
    await interrupted.close();
  }
  assert.equal(external, 0);
  assert.equal(leaked, false);
  console.log('Packaged pages rendered, review closed, no HTTP(S) requests observed.');
} finally {
  await context?.close();
  await rm(extension, { recursive: true, force: true });
}
