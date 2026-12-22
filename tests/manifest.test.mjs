import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { verifyManifest, verifyAsset, verifyDocuments } from '../scripts/manifest.mjs';

const toolbar = { 16: 'icons/16.png', 24: 'icons/24.png', 32: 'icons/32.png', 48: 'icons/48.png' };
const manifest = {
  manifest_version: 3,
  name: 'LatchFill',
  description: 'Review and approve form answers.',
  icons: { ...toolbar, 128: 'icons/128.png' },
  permissions: ['scripting', 'storage', 'sidePanel', 'activeTab'],
  incognito: 'not_allowed',
  action: { default_popup: 'review.html', default_icon: toolbar },
  commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+L' } } },
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'",
  },
};
const files = Object.fromEntries(Object.values(manifest.icons).map(path =>
  [path, readFileSync('apps/extension/public/' + path)]));

it('accepts exactly the four approved permissions in any order', () => {
  verifyManifest(manifest, files);
});

it.each([
  { name: 'LatchFill Development' },
  { name: 'LatchFill Samples' },
  { description: undefined },
  { description: ' ' },
  { description: 'a'.repeat(133) },
  { icons: toolbar },
  { icons: { ...toolbar, 128: 'icons/wrong.png' } },
  { action: { ...manifest.action, default_icon: undefined } },
  { commands: undefined },
  { commands: { ...manifest.commands, fill: { description: 'Fill now' } } },
  { permissions: ['activeTab', 'storage'] },
  { permissions: ['activeTab', 'scripting', 'storage'] },
  { side_panel: { default_path: 'review.html' } },
  { permissions: [...manifest.permissions, 'tabs'] },
  { permissions: [...manifest.permissions, 'storage'] },
  { host_permissions: ['<all_urls>'] },
  { optional_host_permissions: ['https://*/*'] },
  { content_scripts: [{ matches: ['<all_urls>'] }] },
  { externally_connectable: { matches: ['https://example.org/*'] } },
  { action: { ...manifest.action, default_popup: 'popup.html' } },
  { content_security_policy: { extension_pages: "script-src 'self'" } },
])('rejects an expanded or incomplete manifest %j', (change) => {
  expect(() => verifyManifest({ ...manifest, ...change }, files)).toThrow();
});

it('rejects missing, malformed or undersized store icons', () => {
  const verify = bytes => verifyManifest(manifest, { ...files, 'icons/128.png': bytes });
  expect(() => verify(undefined)).toThrow(/Missing icon/);
  expect(() => verify(Buffer.alloc(40))).toThrow(/Invalid PNG/);
  expect(() => verify(files['icons/16.png'])).toThrow(/Incorrect width/);
});

const encoded = source => Buffer.from('\uFEFF' + readFileSync(source, 'utf8'));
const documents = {
  'PRIVACY.txt': encoded('PRIVACY.md'),
  'LICENSE.txt': encoded('LICENSE'),
  'THIRD_PARTY_NOTICES.txt': encoded('THIRD_PARTY_NOTICES.txt'),
};

it('accepts the published policy and license documents from the project', () => {
  verifyDocuments(documents);
  for (const [path, data] of Object.entries(documents)) verifyAsset(path, data.toString(), new Set());
});

it.each(Object.keys(documents))('rejects missing or changed copies of %s', path => {
  expect(() => verifyDocuments({ ...documents, [path]: undefined })).toThrow(/Missing document/);
  expect(() => verifyDocuments({ ...documents, [path]: documents[path].subarray(3) })).toThrow(/differs/);
  expect(() => verifyDocuments({ ...documents, [path]: Buffer.from('outdated') })).toThrow(/differs/);
});

it.each([
  ['notes.txt', ''],
  ['fixtures/PRIVACY.txt', ''],
  ['icons/extra.png', ''],
  ['fixtures/practice.html', ''],
  ['chunks/review.js.map', ''],
  ['background.js', 'fetch(url)'],
  ['chunks/review.js', 'navigator.sendBeacon(url, payload)'],
  ['review.html', '<script src="https://assets.example/app.js"></script>'],
  ['options.html', '<script src="/missing.js"></script>'],
  ['assets/page.css', '@import "https://assets.example/fonts.css"'],
])('refuses unsafe packaged asset %s', (path, text) => {
  expect(() => verifyAsset(path, text, new Set())).toThrow();
});
