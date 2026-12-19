import assert from 'node:assert/strict';

export function verifyManifest(manifest) {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
  assert.equal(manifest.incognito, 'not_allowed');
  assert.equal(manifest.action.default_popup, undefined);
  assert.equal(manifest.content_security_policy.extension_pages,
    "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
  for (const key of [
    'host_permissions', 'optional_host_permissions', 'optional_permissions',
    'content_scripts', 'externally_connectable', 'web_accessible_resources',
  ]) {
    assert.ok(!(key in manifest), 'Unexpected manifest entry: ' + key);
  }
}
