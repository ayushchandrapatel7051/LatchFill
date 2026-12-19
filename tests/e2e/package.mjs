import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const files = unzipSync(await readFile(`apps/extension/.output/latchfill-${version}-chrome.zip`));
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
      '--disable-extensions-except=' + extension,
      '--load-extension=' + extension,
      '--host-resolver-rules=MAP * ~NOTFOUND',
    ],
  });
  context.setDefaultTimeout(8000);
  let external = 0;
  await context.route(/^https?:/, route => {
    external++;
    return route.abort();
  });

  const isWorker = worker => worker.url().endsWith('/background.js');
  const worker = context.serviceWorkers().find(isWorker)
    ?? await context.waitForEvent('serviceworker', isWorker);
  const base = new URL(worker.url());
  assert.equal(base.protocol, 'chrome-extension:');

  const options = await context.newPage();
  await options.goto(new URL('options.html', base).href);
  await options.getByRole('heading', { name: 'Profiles' }).waitFor();

  const review = await context.newPage();
  await review.goto(new URL('review.html', base).href);
  await review.getByRole('heading', { name: 'No form connected' }).waitFor();
  await Promise.all([
    review.waitForEvent('close'),
    review.getByRole('button', { name: 'Close review' }).click(),
  ]);
  assert.equal(external, 0);
  console.log('Packaged pages rendered, review closed, no HTTP(S) requests observed.');
} finally {
  await context?.close();
  await rm(extension, { recursive: true, force: true });
}
