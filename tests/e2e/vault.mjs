import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import ts from 'typescript';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: 'chromium' });
try {
  const page = await browser.newPage();
  const files = new Map();
  for (const path of ['contracts/target', 'vault/codec', 'vault/schema', 'vault/repository', 'profiles/setup', 'profiles/details']) {
    const source = await readFile('packages/' + path + '.ts', 'utf8');
    files.set('/' + path, ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText);
  }
  await page.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'https://vault.example') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    const body = files.get(pathname);
    return body ? route.fulfill({ contentType: 'text/javascript', body }) : route.abort();
  });
  await page.goto('https://vault.example/');
  const result = await page.evaluate(async () => {
    const { create, revise, unlock } = await import('/vault/codec');
    const phrase = ' ' + crypto.randomUUID() + ' Ω ';
    const title = crypto.randomUUID();
    const data = { schemaVersion: 1, profiles: [{ id: crypto.randomUUID(), title, results: [] }] };
    const first = await create(data, phrase);
    const raw = JSON.stringify(first.envelope);
    const next = await revise(first, data);
    const again = await unlock(raw, phrase);
    const { readVault, commit } = await import('/vault/repository');
    const { signal } = new AbortController();
    await commit(undefined, first.envelope, signal);
    const writes = await Promise.allSettled([
      commit(first.envelope, next.envelope, signal),
      commit(first.envelope, next.envelope, signal),
    ]);
    const third = await revise(next, data);
    const aborted = new AbortController();
    aborted.abort();
    const refused = await Promise.allSettled([
      commit(next.envelope, third.envelope, aborted.signal),
      commit(undefined, third.envelope, signal),
    ]);
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = originalPut.apply(this, args);
      this.transaction.abort();
      return request;
    };
    const interrupted = await Promise.allSettled([commit(next.envelope, third.envelope, signal)]);
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('Simulated storage quota', 'QuotaExceededError');
    };
    const quota = await Promise.allSettled([commit(next.envelope, third.envelope, signal)]);
    IDBObjectStore.prototype.put = originalPut;
    const persisted = await readVault(signal);
    const wrong = async (input, attempt = phrase) => {
      try { await unlock(input, attempt); } catch (e) { return e.message === 'Unable to open vault'; }
      return false;
    };
    const tampered = { ...first.envelope };
    tampered.ciphertext = (tampered.ciphertext.startsWith('A') ? 'B' : 'A') + tampered.ciphertext.slice(1);
    return {
      quota: quota[0].status === 'rejected',
      interrupted: interrupted[0].status === "rejected",
      conflict: writes.filter(r => r.status === "fulfilled").length === 1,
      aborted: refused.every(r => r.status === "rejected"),
      intact: persisted === JSON.stringify(next.envelope) && (await unlock(persisted, phrase)).data.profiles[0].title === title,
      roundTrip: JSON.stringify(again.data) === JSON.stringify(data),
      privateKey: !again.key.extractable,
      hidden: !raw.includes(phrase) && !raw.includes(title),
      fresh: next.envelope.iv !== first.envelope.iv && next.envelope.revision === 2,
      rejected: await wrong(raw, phrase.trim()) && await wrong(JSON.stringify(tampered)) &&
        await wrong(JSON.stringify({ ...first.envelope, revision: 2 })),
    };
  });
  assert.ok(Object.values(result).every(Boolean), 'Browser vault checks failed');
  console.log('Browser vault round trip, wrong phrase, fresh IV and tamper checks passed.');
} finally { await browser.close(); }
