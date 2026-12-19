import { defineBackground } from 'wxt/utils/define-background';
import { capture } from '../../../packages/adapter/target';
import { exchange } from '../lib/offers';

async function openReview(tab: chrome.tabs.Tab) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const target = await capture(tab, token).catch(() => undefined);
  await exchange(token, target);
  const url = chrome.runtime.getURL('review.html') + (target ? '#' + token : '');
  await chrome.tabs.create({ url });
}

export default defineBackground(() => {
  chrome.action.onClicked.addListener(tab => {
    void openReview(tab).catch(() => chrome.action.setBadgeText({ text: '!' }));
  });
});
