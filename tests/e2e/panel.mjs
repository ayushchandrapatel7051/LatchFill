// The side panel, opened from the real toolbar popup with a real user gesture.
// Playwright does not list side panels as pages, so the settings page reads the
// panel's own document through chrome.extension.getViews.
//
//   pnpm verify:package && CHROMIUM_PATH=/usr/bin/brave-browser node tests/e2e/panel.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const files = unzipSync(await readFile(`apps/extension/.output/latchfill-${version}-chrome.zip`));
const extension = await mkdtemp(join(tmpdir(), 'latchfill-panel-'));
const form = `<!doctype html><title>Form</title><form>
  <label>Full name <input id="name"></label><label>Phone <input id="phone"></label>
  <div style="height:3000px"></div><label>Email <input id="email" type="email"></label></form>`;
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
    args: ['--enable-unsafe-extension-debugging', '--disable-extensions-except=' + extension, '--load-extension=' + extension,
      '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  context.setDefaultTimeout(8000);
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
  await settings.getByLabel('Full name', { exact: true }).fill('Rowan Vale');
  await settings.getByLabel('Phone', { exact: true }).fill('+1 202-555-0133');
  await settings.getByLabel('Personal email', { exact: true }).fill('rowan@home.example');
  await settings.getByRole('button', { name: 'Continue to encryption' }).click();
  const phrase = 'panel-' + crypto.randomUUID();
  await settings.getByLabel('Passphrase', { exact: true }).fill(phrase);
  await settings.getByLabel('Confirm passphrase').fill(phrase);
  await settings.getByRole('button', { name: 'Create vault' }).click();
  await settings.getByRole('heading', { name: 'Saved profiles' }).waitFor();

  const site = await context.newPage();
  await site.route(/^https:\/\/(form|other)\.example\//, route => route.fulfill({ contentType: 'text/html', body: form }));
  const cdp = await context.browser().newBrowserCDPSession();
  /** Runs in the popup or the panel's document. */
  const view = (kind, action, name) => settings.evaluate(([kind, action, name]) => {
    const found = kind === 'popup' ? chrome.extension.getViews({ type: 'popup' })[0] :
      chrome.extension.getViews().find(v => v.location.search.startsWith('?panel='));
    if (!found) return null;
    const page = found.document;
    const button = [...page.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent.trim()).startsWith(name));
    if (action === 'press') { button.click(); return true; }
    if (action === 'has') return !!button;
    if (action === 'later') { const now = found.Date.now; found.Date.now = () => now() + name; return true; }
    if (action === 'size') return [page.documentElement.scrollWidth <= found.innerWidth,
      Math.abs(page.querySelector('.popup').getBoundingClientRect().height - found.innerHeight) < 2];
    return page.body?.innerText;
  }, [kind, action, name]);
  const see = async (kind, wording) => {
    for (let i = 0; i < 160; i++) {
      const text = await view(kind, 'text');
      if (text?.includes(wording)) return text;
      await new Promise(done => setTimeout(done, 50));
    }
    throw Error(`The ${kind} never showed ${wording}. It showed: ` + await view(kind, 'text'));
  };
  const toolbar = async () => {
    await site.bringToFront();
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    await cdp.send('Extensions.triggerAction', { id, targetId: targetInfos.find(info => info.url === site.url()).targetId });
    await see('popup', 'Review answers');
  };
  const expand = async () => {
    const { targetInfos } = await cdp.send('Target.getTargets');
    const popup = targetInfos.find(info => info.url === `chrome-extension://${id}/review.html`);
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: popup.targetId, flatten: false });
    await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: 1, method: 'Runtime.evaluate',
      params: { expression: `document.querySelector('[aria-label="Open in side panel"]').click()`, userGesture: true } }) });
    await settings.waitForFunction(() => !chrome.extension.getViews({ type: 'popup' }).length);
  };
  const values = () => site.evaluate(() => [...document.querySelectorAll('input')].map(input => input.value));

  await site.goto('https://form.example/one');
  await toolbar();
  assert.equal(await view('popup', 'has', 'Scan again'), false);
  await expand();
  // The popup is gone; the panel scanned the same page and never fills by itself.
  await see('panel', 'https://form.example');
  await see('panel', '2 selected');
  assert.equal(await view('panel', 'has', 'Open in side panel'), false);
  assert.deepEqual(await values(), ['', '', '']);
  assert.deepEqual(await view('panel', 'size'), [true, true]);
  await view('panel', 'press', 'Fill 2 selected');
  await see('panel', '2 verified · 0 skipped');
  await see('panel', 'Scanning again or closing the panel ends undo.');

  // Unlike the popup, it survives work on the page, and undo still works.
  await site.locator('#phone').click();
  await site.locator('#phone').fill('edited');
  await site.locator('#email').scrollIntoViewIfNeeded();
  await view('panel', 'press', 'Undo unchanged fields');
  await see('panel', '1 restored · 1 left unchanged');
  assert.deepEqual(await values(), ['', 'edited', '']);

  // Scanning again finds the field that is in view now. It is still filled
  // after scrolling away, but not once something covers it.
  await site.locator('#email').scrollIntoViewIfNeeded();
  await view('panel', 'press', 'Scan again');
  await see('panel', 'rowan@home.example');
  await site.evaluate(() => scrollTo(0, 0));
  await view('panel', 'press', 'Fill ');
  await see('panel', '1 verified · 0 skipped');
  assert.equal((await values())[2], 'rowan@home.example');
  await site.evaluate(() => {
    const cover = document.body.appendChild(document.createElement('div'));
    cover.style = 'position:fixed;inset:0;background:white';
    scrollTo(0, 0);
  });
  await view('panel', 'press', 'Undo unchanged fields');
  await see('panel', '0 restored · 1 left unchanged');

  // A page change stops the review. The same site can be scanned again.
  await site.goto('https://form.example/two');
  await see('panel', 'The page changed or the time ran out.');
  assert.equal(await view('panel', 'has', 'Fill '), false);
  await view('panel', 'press', 'Scan again');
  await see('panel', '2 selected');

  // Ten minutes end the review; five do not.
  await view('panel', 'later', 300_000);
  await view('panel', 'press', 'Clear selection');
  await see('panel', '0 selected');
  await view('panel', 'later', 300_001);
  await view('panel', 'press', 'Select all');
  await see('panel', 'The page changed or the time ran out.');

  // The toolbar popup takes over, and opening the panel from it starts afresh.
  await site.reload();
  await view('panel', 'press', 'Scan again');
  await see('panel', '2 selected');
  await toolbar();
  await see('panel', 'LatchFill was opened somewhere else');
  await expand();
  await see('panel', '2 selected');

  // Another site is out of reach until the user clicks the toolbar there.
  await site.goto('https://other.example/one');
  await see('panel', 'Review expired');
  await view('panel', 'press', 'Scan again');
  await see('panel', 'No form connected');
  assert.deepEqual(await values(), ['', '', '']);
  await toolbar();
  await expand();
  await see('panel', 'https://other.example');

  // The address alone connects nothing when it is opened as a tab.
  const tab = await settings.evaluate(async () => (await chrome.tabs.query({ url: 'https://other.example/*' }))[0]?.id ?? 1);
  const loose = await context.newPage();
  await loose.goto(`chrome-extension://${id}/review.html?panel=${tab}&at=1`);
  await loose.getByRole('heading', { name: 'No form connected' }).waitFor();
  await loose.close();

  // Locking closes the panel and clears the session.
  await site.bringToFront();
  await view('panel', 'press', 'Scan again');
  await see('panel', '2 selected');
  await view('panel', 'press', 'Lock now');
  await settings.waitForFunction(() => !chrome.extension.getViews().some(v => v.location.search.startsWith('?panel=')));
  assert.deepEqual(await settings.evaluate(async () => Object.keys(await chrome.storage.session.get(null))), []);
  assert.equal(outside, 0);
  console.log('Side panel passed: fill, undo, rescan, expiry, takeover, site change and lock.');
} finally {
  await context?.close();
  await rm(extension, { recursive: true, force: true });
}
