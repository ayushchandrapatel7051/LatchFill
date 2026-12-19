# LatchFill

A desktop Chrome extension for reviewing saved answers before filling forms.

This development build opens a review tab from the toolbar. It does not read form fields, collect answers, or write to websites. Profile setup is unavailable.

## Build and load

Use Node.js 22.23 or later in the 22.x series and pnpm 10.28.2. With Corepack installed, run `corepack enable pnpm` first.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm verify:package
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`. Pin LatchFill and click its toolbar button. Confirm the review tab opens and closes without changing the original page. Open **Extension options** to check the profiles page.

Use `pnpm dev` for local UI development. Only the production build is intended for permission checks. The package check creates a ZIP and inspects its manifest and entry points. It does not exercise Chrome's toolbar grant or measure network traffic.

## Code boundaries

- `apps/extension` connects the toolbar worker and React pages.
- `packages/contracts` defines shared data without browser side effects.
- `packages/matcher` handles decision policy. A separate compiler check excludes browser and Node globals.
- `tests` covers decisions and rejection of unsafe manifests.
- `scripts` checks packaged output. Production requests only `activeTab`, `scripting` and `storage`.
