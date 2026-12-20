// Local `samples` and dev builds only. Production builds compile out the
// sample buttons and the fictional data; `pnpm verify:package` checks that.
export const samplesEnabled = import.meta.env.MODE === 'samples' || import.meta.env.MODE === 'development';
