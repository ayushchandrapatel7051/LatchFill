import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { verifyAsset, verifyDocuments, verifyManifest } from './manifest.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const archive = `apps/extension/.output/latchfill-${version}-chrome.zip`;
const files = unzipSync(readFileSync(archive));
const manifest = JSON.parse(strFromU8(files['manifest.json']));
verifyManifest(manifest, files);
verifyDocuments(files);

// Revisit the notices whenever a bundled library or generated runtime changes.
const require = createRequire(import.meta.url);
const fromReactDom = createRequire(require.resolve('react-dom'));
const fromWxt = createRequire(require.resolve('wxt'));
const fromVite = createRequire(fromWxt.resolve('vite'));
const notices = strFromU8(files['THIRD_PARTY_NOTICES.txt']).split(/\r?\n/);
for (const { name, version, license } of [
  require('react/package.json'), require('react-dom/package.json'), fromReactDom('scheduler/package.json'),
  require('../node_modules/wxt/package.json'), fromWxt('@wxt-dev/browser/package.json'), fromVite('rolldown/package.json'),
]) {
  assert.equal(license, 'MIT', 'Review license for ' + name);
  assert.ok(notices.includes(name + '@' + version), 'Review notices for ' + name + '@' + version);
}

assert.equal(manifest.version, version);
assert.equal(manifest.options_ui?.page ?? manifest.options_page, 'options.html');
for (const path of ['review.html', 'options.html', manifest.background.service_worker]) {
  assert.ok(files[path]?.length, 'Missing entry point: ' + path);
}
const paths = new Set(Object.keys(files));
const icons = new Set(Object.values(manifest.icons));
for (const [path, data] of Object.entries(files)) {
  if (['assets/', 'chunks/', 'icons/'].includes(path) && data.length === 0) continue;
  if (icons.has(path)) continue; // Only the exact PNGs checked by verifyManifest are binary.
  const text = strFromU8(data);
  verifyAsset(path, text, paths);
  assert.doesNotMatch(text, /campus\.example|home\.example|placement\.example|sample\.example|sample profiles/i,
    'Unexpected practice or sample data in production');
}
console.log('Verified', archive, manifest.permissions);
