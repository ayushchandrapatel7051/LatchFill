import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkReflow, doubleZoom } from './reflow.mjs';

// Rehearse the task card on both layouts. Only consenting participants can
// provide usability feedback and paired times. Never count automation as a pair.
const card = {
  'Full name': 'Practice Applicant',
  'Personal email': 'practice@home.example',
  'Work email': 'staff@lab.example',
  Phone: '0010000000',
  'Current city': 'Example City',
};
const blank = { 'Preferred city': '', 'Verification code': '' };

export async function rehearseWorkshops(source, invoke) {
  for (const layout of ['a', 'b']) {
    const url = 'https://placement.example/workshop-' + layout;
    const body = await readFile('fixtures/pilot/workshop-' + layout + '.html', 'utf8');
    await source.route(url, route => route.fulfill({ contentType: 'text/html', body }));
    await source.goto(url);
    await source.evaluate(() => {
      window.submissions = 0;
      document.addEventListener('submit', event => { event.preventDefault(); window.submissions++; });
    });
    const input = label => source.getByLabel(label, { exact: true });
    const check = async expected => {
      for (const [label, value] of Object.entries({ ...expected, ...blank })) {
        assert.equal(await input(label).inputValue(), value, 'Workshop ' + layout + ': ' + label);
      }
      assert.equal(await source.evaluate(() => window.submissions), 0);
    };
    for (const [label, value] of Object.entries(card)) await input(label).fill(value);
    await check(card);
    await source.locator('form').evaluate(form => form.reset());

    const page = await invoke();
    await page.getByRole('button', { name: 'Quick setup' }).click();
    await page.getByLabel('Working professional').check();
    for (const section of ['Employment', 'Address']) {
      await page.locator('summary').filter({ hasText: section }).click();
    }
    for (const [label, value] of Object.entries(card)) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Use once' }).click();
    await page.getByRole('heading', { name: 'Review answers' }).waitFor();
    await doubleZoom(page, layout === 'a' ? 800 : 640);
    const empty = Object.fromEntries(Object.keys(card).map(label => [label, '']));
    await check(empty);
    for (const label of Object.keys(card)) await page.getByLabel(label, { exact: true }).check();
    assert.ok(await page.getByLabel('Preferred city', { exact: true }).isDisabled());
    assert.equal(await page.getByLabel('Verification code').count(), 0);
    await page.getByRole('button', { name: 'Fill 5 selected' }).click();
    await page.getByText('5 verified · 0 skipped').waitFor();
    await checkReflow(page);
    await check(card);
    await page.getByRole('button', { name: 'Undo unchanged fields' }).click();
    await page.getByText('5 restored · 0 left unchanged').waitFor();
    await check(empty);
    await page.close();
  }
  console.log('Workshop rehearsal passed on A and B. No participant data or timing collected.');
}
