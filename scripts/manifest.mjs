import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readerFiles } from './reader.mjs';

const toolbarIcons = { 16: 'icons/16.png', 24: 'icons/24.png', 32: 'icons/32.png', 48: 'icons/48.png' };
const icons = { ...toolbarIcons, 128: 'icons/128.png' };
const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

export function verifyManifest(manifest, files) {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'LatchFill');
  assert.ok(typeof manifest.description === 'string' && manifest.description.trim() &&
    manifest.description.length <= 132, 'Expected a description of up to 132 characters');
  assert.deepEqual(manifest.icons, icons);
  assert.deepEqual(manifest.action.default_icon, toolbarIcons);
  for (const [size, path] of Object.entries(icons)) {
    assert.ok(files[path]?.length, 'Missing icon: ' + path);
    const png = Buffer.from(files[path]);
    assert.ok(png.length >= 33 && png.subarray(0, 16).equals(pngHeader), 'Invalid PNG header: ' + path);
    assert.equal(png.readUInt32BE(16), Number(size), 'Incorrect width: ' + path);
    assert.equal(png.readUInt32BE(20), Number(size), 'Incorrect height: ' + path);
  }
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'sidePanel', 'storage']);
  assert.equal(manifest.incognito, 'not_allowed');
  assert.equal(manifest.action.default_popup, 'review.html');
  assert.deepEqual(manifest.commands, { _execute_action: { suggested_key: { default: 'Alt+Shift+L' } } });
  assert.equal(manifest.content_security_policy.extension_pages,
    "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
  for (const key of [
    'host_permissions', 'optional_host_permissions', 'optional_permissions',
    'content_scripts', 'externally_connectable', 'web_accessible_resources',
    // The panel opens for one tab from the popup, never for the whole browser.
    'side_panel',
  ]) {
    assert.ok(!(key in manifest), 'Unexpected manifest entry: ' + key);
  }
}

const requiredDocuments = new Map([
  ['PRIVACY.txt', 'PRIVACY.md'],
  ['LICENSE.txt', 'LICENSE'],
  ['THIRD_PARTY_NOTICES.txt', 'THIRD_PARTY_NOTICES.txt'],
]);

export function verifyDocuments(files) {
  for (const [path, source] of requiredDocuments) {
    assert.ok(files[path]?.length, 'Missing document: ' + path);
    const expected = Buffer.from('\uFEFF' + readFileSync(source, 'utf8'));
    assert.ok(expected.equals(files[path]), 'Document differs from source: ' + path);
  }
}

const reader = readerFiles();
export function verifyReader(files) {
  for (const [path, text] of Object.entries(reader)) {
    assert.ok(files[path] && Buffer.from(text).equals(files[path]), 'PDF reader differs from its source: ' + path);
  }
}

export function verifyAsset(path, text, paths) {
  if (path in reader) return; // Compared byte for byte by verifyReader.
  if (requiredDocuments.has(path)) return; // Compared byte for byte by verifyDocuments.
  assert.match(path, /^(manifest\.json|(?:options|review)\.html|background\.js|chunks\/[\w-]+\.js|assets\/[\w-]+\.css)$/);
  if (path.endsWith('.html')) {
    for (const [, link] of text.matchAll(/\b(?:src|href)=["']([^"']*)["']/gi)) {
      assert.ok(link.startsWith('/') && paths.has(link.slice(1)), 'Missing or external page asset');
    }
  }
  if (path.endsWith('.css')) assert.doesNotMatch(text, /@import|url\s*\(/i);
  if (path.endsWith('.js')) {
    assert.doesNotMatch(text, /\b(?:fetch|sendBeacon|WebSocket|EventSource|XMLHttpRequest|eval)\s*\(/);
    assert.doesNotMatch(text, /\bimport\s*\(\s*['"`]?https?:/);
  }
}
