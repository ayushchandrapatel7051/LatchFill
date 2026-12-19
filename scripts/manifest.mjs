import assert from 'node:assert/strict';

export function verifyManifest(manifest) {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
  assert.equal(manifest.incognito, 'not_allowed');
  assert.equal(manifest.action.default_popup, 'review.html');
  assert.equal(manifest.content_security_policy.extension_pages,
    "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
  for (const key of [
    'host_permissions', 'optional_host_permissions', 'optional_permissions',
    'content_scripts', 'externally_connectable', 'web_accessible_resources',
  ]) {
    assert.ok(!(key in manifest), 'Unexpected manifest entry: ' + key);
  }
}

export function verifyAsset(path, text, paths) {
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
