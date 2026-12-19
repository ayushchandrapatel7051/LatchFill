import { expect, it } from 'vitest';
import { verifyManifest, verifyAsset } from '../scripts/manifest.mjs';

const manifest = {
  manifest_version: 3,
  permissions: ['scripting', 'storage', 'activeTab'],
  incognito: 'not_allowed',
  action: { default_popup: 'review.html' },
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'",
  },
};

it('accepts exactly the three approved permissions in any order', () => {
  verifyManifest(manifest);
});

it.each([
  { permissions: ['activeTab', 'storage'] },
  { permissions: [...manifest.permissions, 'tabs'] },
  { permissions: [...manifest.permissions, 'storage'] },
  { host_permissions: ['<all_urls>'] },
  { optional_host_permissions: ['https://*/*'] },
  { content_scripts: [{ matches: ['<all_urls>'] }] },
  { externally_connectable: { matches: ['https://example.org/*'] } },
  { action: { default_popup: 'popup.html' } },
  { content_security_policy: { extension_pages: "script-src 'self'" } },
])('rejects an expanded or incomplete manifest %j', (change) => {
  expect(() => verifyManifest({ ...manifest, ...change })).toThrow();
});

it.each([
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
