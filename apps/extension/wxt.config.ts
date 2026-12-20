import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ build: { modulePreload: { polyfill: false } } }),
  manifest: ({ mode }) => ({
    // The local `samples` build can sit beside the production build without confusion.
    name: mode === 'samples' ? 'LatchFill Samples' : 'LatchFill Development',
    version: '0.1.0',
    permissions: ['activeTab', 'scripting', 'storage'],
    incognito: 'not_allowed',
    action: { default_popup: 'review.html', default_title: 'Review this form' },
    ...(mode !== 'development' && {
      content_security_policy: {
        extension_pages: "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'",
      },
    }),
  }),
});
