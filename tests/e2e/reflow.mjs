import assert from 'node:assert/strict';

// Use browser zoom in the isolated tab hosting the packaged popup. A CSS
// transform alone doesn't change the layout viewport at Chrome's popup cap.
export async function doubleZoom(page, width = 800) {
  await page.setViewportSize({ width, height: 600 });
  await page.evaluate(async () => {
    const { id } = await chrome.tabs.getCurrent();
    await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-tab' });
    await chrome.tabs.setZoom(id, 2);
  });
  await page.waitForFunction(w => innerWidth === w / 2 && innerHeight === 300, width);
  await checkReflow(page);
}

export async function checkReflow(page) {
  const overflow = await page.evaluate(() => {
    const problems = [];
    for (const el of document.querySelectorAll('html, body, .popup, .scroll, .action-bar, .vault-nav, .actions')) {
      if (el.scrollWidth > el.clientWidth + 1) problems.push(el.className || el.tagName);
    }
    for (const button of document.querySelectorAll('button')) {
      const { left, right } = button.getBoundingClientRect();
      if (left < -1 || right > innerWidth + 1) problems.push(button.textContent);
    }
    return problems;
  });
  assert.deepEqual(overflow, [], 'Popup content must fit without horizontal scrolling');
}

export async function tabTo(page, name) {
  const button = page.getByRole('button', { name, exact: true });
  await button.waitFor();
  for (let i = 0; i < 40; i++) {
    if (await button.evaluate(el => el === document.activeElement)) {
      assert.ok(await button.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.matches(':focus-visible') && r.top >= 0 && r.bottom <= innerHeight + 1 &&
          el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }), 'Focused button is clipped or obscured: ' + name);
      return;
    }
    await page.keyboard.press('Tab');
  }
  assert.fail('Unreachable by Tab: ' + name);
}
