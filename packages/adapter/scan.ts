import { validScan, type Field, type Snapshot } from '../contracts/scan';
import { validTarget, type Target } from '../contracts/target';
import type { BoundWindow } from './target';

// Keep helpers inside the injected function. No page event or shared DOM channel.
function inspect(origin: string, run: string): Snapshot | null {
  const host = window as BoundWindow;
  const active = () => window === top && location.origin === origin &&
    host.latchTargets?.get(run)?.() === true;
  if (!active()) return null;

  const blocked = /password|passcode|otp|one.?time|verification|authenticat|security|captcha|credit|debit|card|cvv|cvc|cc-|payment|bank|account|routing|iban|swift|tax|government|national.?id|social.?security|ssn|aadha|passport|licen[cs]e|medical|health|disabil|insurance|diagnos|consent|terms|agree|legal|eligib|citizenship|visa|authoriz|declar|signature|gender|religion|caste|birth|\b(pin|pan|tin|dob)\b/i;
  const unsafeForm = /sign.?in|log.?in|password|payment|checkout|billing|bank|credit.?card/i;
  const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

  function visible(node: HTMLElement) {
    const rect = node.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2 || rect.left < 0 || rect.top < 0 ||
        rect.right > innerWidth || rect.bottom > innerHeight ||
        node.closest('[hidden],[inert],[aria-hidden=true],[aria-disabled=true],[contenteditable]')) return false;
    for (let el: HTMLElement | null = node; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (style.visibility !== 'visible' || Number(style.opacity) < 0.5 ||
          style.clipPath !== 'none' || style.filter !== 'none' || style.clip !== 'auto') return false;
    }
    return true;
  }

  function describe(input: HTMLInputElement, handle: string, empty = true) {
    const kind = input.type;
    if (kind === 'password') return 'protected';
    if ((kind !== 'email' && kind !== 'text' && kind !== 'tel' && kind !== 'url') ||
        !input.isConnected || input.getRootNode() !== document ||
        input.matches(':disabled,[readonly],[role],[list],[multiple],[aria-readonly=true],[onchange],[oninput]') ||
        (empty && (input.value !== '' || input.defaultValue !== '')) || !visible(input)) return;
    const rect = input.getBoundingClientRect();
    if (document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) !== input) return;
    const labels = input.labels;
    const labelNode = labels?.[0];
    if (!labelNode || labels.length !== 1 || !visible(labelNode) ||
        labelNode.querySelector('textarea,select,[contenteditable]') ||
        input.hasAttribute('aria-labelledby') || input.hasAttribute('aria-describedby')) return;
    const label = clean(labelNode.innerText);
    const legend = input.closest('fieldset')?.querySelector(':scope > legend');
    const section = legend instanceof HTMLElement ? clean(legend.innerText) : '';
    const hint = clean(input.placeholder);
    const autocomplete = clean(input.getAttribute('autocomplete') ?? '');
    const aria = clean(input.getAttribute('aria-label') ?? '');
    const form = input.form;
    const context = [form?.id ?? '', form?.name ?? '', form?.getAttribute('aria-label') ?? '',
      ...Array.from((form ?? document).querySelectorAll('h1,h2,h3,[role=heading]'), h => h.textContent ?? '')];
    const signals = [label, section, hint, autocomplete, aria, input.name, input.id, ...context];
    if (signals.some(s => s.length > 160) || context.length > 12) return;
    if (signals.some(s => blocked.test(clean(s)) || unsafeForm.test(clean(s))) ||
        form?.querySelector('input[type=password],input[autocomplete^="cc-"]')) return 'protected';
    if (!label || (aria && aria !== label)) return;
    const field: Field = { handle, kind, label, section, hint, autocomplete, maxLength: input.maxLength };
    return field;
  }

  const scan: Snapshot = { fields: [], protectedCount: 0, skipped: 0, truncated: false };
  const nodes = document.querySelectorAll('input,textarea,select,[contenteditable=true]');
  const start = performance.now();
  for (let index = 0; index < nodes.length; index++) {
    if (index === 500 || scan.fields.length === 100 || performance.now() - start > 200) {
      scan.truncated = true;
      break;
    }
    const input = nodes[index];
    if (!(input instanceof HTMLInputElement)) { scan.skipped++; continue; }
    const field = describe(input, crypto.randomUUID());
    if (field === 'protected') scan.protectedCount++;
    else if (!field) scan.skipped++;
    else scan.fields.push(field);
  }
  if (!active() || new TextEncoder().encode(JSON.stringify(scan)).length > 262144) return null;
  return scan;
}

export async function scanDocument(target: Target, run: string) {
  if (!validTarget(target, Date.now())) throw Error();
  const results = await chrome.scripting.executeScript({
    target: { tabId: target.tabId, documentIds: [target.documentId] },
    world: 'ISOLATED', func: inspect, args: [target.origin, run],
  });
  const [result] = results;
  if (results.length !== 1 || result?.documentId !== target.documentId ||
      result.frameId !== 0 || !validScan(result.result) || !validTarget(target, Date.now())) throw Error();
  return result.result;
}
