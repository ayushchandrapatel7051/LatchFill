import { readFileSync } from 'node:fs';
import { defineConfig } from 'wxt';
import documents from './documents.json';
import { readerFiles } from '../../scripts/reader.mjs';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // Keep package verification independent of the checkout directory name.
  zip: { name: 'latchfill' },
  hooks: {
    'build:publicAssets'(wxt, files) {
      for (const { source, path } of documents) {
        // Chrome guesses a legacy encoding for plain text without a UTF-8 marker.
        const text = readFileSync(`${wxt.config.root}/../../${source}`, 'utf8');
        files.push({ contents: '\uFEFF' + text, relativeDest: path });
      }
      // Settings loads the PDF reader only when the user picks a resume.
      for (const [path, contents] of Object.entries(readerFiles(`${wxt.config.root}/../..`))) {
        files.push({ contents, relativeDest: path });
      }
    },
  },
  vite: () => ({ build: { modulePreload: { polyfill: false } } }),
  manifest: ({ mode }) => ({
    name: mode === 'production' ? 'LatchFill' : mode === 'samples' ? 'LatchFill Samples' : 'LatchFill Development',
    description: 'Review suggested answers and fill only the fields you approve. Saved profiles are encrypted on your device.',
    version: '0.1.0',
    // sidePanel only shows the review beside the page. It grants no site access.
    permissions: ['activeTab', 'scripting', 'sidePanel', 'storage'],
    incognito: 'not_allowed',
    // Chrome opens the popup and grants the tab exactly as a toolbar click does.
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+L' } } },
    // WXT discovers the full manifest icon set in public/icons, including the store PNG.
    action: {
      default_popup: 'review.html',
      default_title: 'Review this form',
      default_icon: { 16: 'icons/16.png', 24: 'icons/24.png', 32: 'icons/32.png', 48: 'icons/48.png' },
    },
    ...(mode !== 'development' && {
      content_security_policy: {
        extension_pages: "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'",
      },
    }),
  }),
});
