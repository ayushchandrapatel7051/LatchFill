import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { verifyAsset, verifyManifest } from './manifest.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const archive = `apps/extension/.output/latchfill-${version}-chrome.zip`;
const files = unzipSync(readFileSync(archive));
const manifest = JSON.parse(strFromU8(files['manifest.json']));
verifyManifest(manifest);
assert.equal(manifest.version, version);
assert.equal(manifest.options_ui?.page ?? manifest.options_page, 'options.html');
for (const path of ['review.html', 'options.html', manifest.background.service_worker]) {
  assert.ok(files[path]?.length, 'Missing entry point: ' + path);
}
const paths = new Set(Object.keys(files));
for (const [path, data] of Object.entries(files)) {
  if ((path === "assets/" || path === "chunks/") && data.length === 0) continue;
  verifyAsset(path, strFromU8(data), paths);
  assert.doesNotMatch(strFromU8(data), /campus\.example|home\.example|placement\.example|sample\.example|sample profiles/i,
    'Unexpected practice or sample data in production');
}
console.log('Verified', archive, manifest.permissions);
