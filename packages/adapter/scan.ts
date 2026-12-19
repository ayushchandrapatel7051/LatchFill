import { validScan, type Field, type Snapshot } from '../contracts/scan';
import { validTarget, type Target } from '../contracts/target';
import type { BoundWindow, Outcome, Operation } from './target';

// Keep helpers inside the injected function. No page event or shared DOM channel.
async function inspect(origin: string, run: string): Promise<Snapshot | null> {
  const host = window as BoundWindow;
  const binding = host.latchTargets?.get(run);
  const active = () => window === top && location.origin === origin &&
    binding?.active() === true;
  if (!binding || binding.attempted || !active()) return null;

  const blocked = /password|passcode|otp|two.?factor|2fa|mfa|identity|beneficiary|emergency|guardian|parent|spouse|relative|reference.?contact|referee|nominee|depend[ae]nt|one.?time|verification|authenticat|security|captcha|credit|debit|card|cvv|cvc|cc-|payment|bank|account|routing|iban|swift|tax|government|national.?id|social.?security|ssn|aadha|passport|licen[cs]e|medical|health|disabil|insurance|diagnos|consent|terms|agree|legal|eligib|citizenship|visa|authoriz|declar|signature|gender|religion|caste|birth|\b(pin|pan|tin|dob)\b/i;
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

  type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  const optionIds = new WeakMap<HTMLOptionElement, string>();
  function describe(input: Control, handle: string, empty = true) {
    const kind = input instanceof HTMLSelectElement ? 'select' :
      input instanceof HTMLTextAreaElement ? 'textarea' : input.type;
    if (kind === 'password') return 'protected';
    if ((kind !== 'email' && kind !== 'text' && kind !== 'tel' && kind !== 'url' &&
          kind !== 'date' && kind !== 'select' && kind !== 'textarea') ||
        !input.isConnected || input.getRootNode() !== document ||
        input.matches(':disabled,[readonly],[role],[list],[multiple],[aria-readonly=true],[onchange],[oninput]') ||
        (empty && (input.value !== '' || ('defaultValue' in input && input.defaultValue !== ''))) || !visible(input)) return;
    const rect = input.getBoundingClientRect();
    for (const factor of [0.2, 0.5, 0.8]) {
      if (document.elementFromPoint(rect.x + rect.width * factor, rect.y + rect.height / 2) !== input) return;
    }
    const labels = input.labels;
    const labelNode = labels?.[0];
    if (!labelNode || labels.length !== 1 || !visible(labelNode) ||
        labelNode.querySelector('textarea,select,[contenteditable]') ||
        input.hasAttribute('aria-labelledby') || input.hasAttribute('aria-describedby')) return;
    const label = clean(labelNode.innerText);
    const legend = input.closest('fieldset')?.querySelector(':scope > legend');
    const section = legend instanceof HTMLElement ? clean(legend.innerText) : '';
    const hint = 'placeholder' in input ? clean(input.placeholder) : '';
    const autocomplete = clean(input.getAttribute('autocomplete') ?? '');
    const aria = clean(input.getAttribute('aria-label') ?? '');
    const form = input.form;
    const headings = document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]');
    if (headings.length > 8) return;
    const context = [document.title, form?.id ?? '', form?.name ?? '', form?.getAttribute('aria-label') ?? '',
      ...Array.from(headings, h => h.textContent ?? '')];
    const birth = kind === 'date' && label.toLowerCase() === 'date of birth';
    const safeDateKey = (key: string) => birth && /^(date of birth|dob|birthdate|birth_date)$/i.test(key) ? '' : key;
    const signals = [safeDateKey(label), section, hint, autocomplete, safeDateKey(aria),
      safeDateKey(input.name), safeDateKey(input.id), ...context];
    if (signals.some(s => typeof s !== 'string' || s.length > 160 || /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s)) || context.length > 12) return;
    if (signals.some(s => blocked.test(clean(s)) || unsafeForm.test(clean(s))) ||
        form?.querySelector('input[type=password],input[autocomplete^="cc-"]')) return 'protected';
    if (form) {
      const buttons = form.querySelectorAll('button, input[type=submit]');
      if (buttons.length > 30 || Array.from(buttons).some(node => unsafeForm.test(
          node instanceof HTMLInputElement ? node.value : node.textContent ?? ''))) return 'protected';
    }
    if (input.closest('fieldset')?.parentElement?.closest('fieldset') ||
        form?.matches('[onchange],[oninput]') || input.closest('[onchange],[oninput]')) return;
    if (!label || (aria && aria !== label)) return;
    const field: Field = { handle, kind, label, section, hint, autocomplete, maxLength: 'maxLength' in input ? input.maxLength : -1 };
    if (input instanceof HTMLSelectElement) {
      if (input.size > 1 || input.options.length > 100 || !input.options.length ||
          (empty && input.selectedIndex !== 0) || input.options[0]?.value !== '' ||
          !/^(|[-–— ]*(select|choose)( (year|one|an option))?[-–— ]*)$/i.test(clean(input.options[0].label))) return;
      field.choices = [];
      const labels = new Set<string>();
      for (const option of Array.from(input.options).slice(1)) {
        const text = clean(option.label);
        if (!text || text.length > 120 || labels.has(text) || option.defaultSelected) return;
        labels.add(text);
        if (option.matches(':disabled,[hidden]') || option.closest('optgroup[hidden]') || !option.value) continue;
        const id = optionIds.get(option) ?? crypto.randomUUID();
        optionIds.set(option, id);
        field.choices.push({ id, text });
      }
      if (!field.choices.length) return;
    }
    return field;
  }

  const signal = binding.signal;
  function track(input: Control, field: Field) {
    const form = input.form;
    const label = input.labels?.[0];
    const options = input instanceof HTMLSelectElement ? Array.from(input.options) : [];
    const signature = () => JSON.stringify([input.id, input.name, input.required, input.inputMode,
      ...['pattern', 'minlength', 'min', 'max', 'step', 'value'].map(k => input.getAttribute(k)),
      form?.action, form?.method, options.map(o => [o.label, o.value, o.disabled, o.hidden])]);
    const original = signature();
    const section = input.closest('fieldset');
    function unchanged(empty: boolean) {
      if (input instanceof HTMLSelectElement && (input.options.length !== options.length ||
          options.some((o, i) => o !== input.options[i]))) return false;
      return active() && input.closest('fieldset') === section && input.form === form && input.labels?.[0] === label &&
        original === signature() && JSON.stringify(describe(input, field.handle, empty)) === JSON.stringify(field);
    }
    let consumed = false;
    let verified: string | undefined;
    let option: HTMLOptionElement | undefined;
    const matches = (value: string) => input.value === value &&
      (!(input instanceof HTMLSelectElement) || input.selectedOptions[0] === option);
    let dirty = false;
    const markDirty = () => { dirty = true; };
    const edit = new Event('input', { bubbles: true });
    const change = new Event('change', { bubbles: true });
    const observe = (event: Event) => {
      if (event !== edit && event !== change) markDirty();
    };
    return async (command: Operation): Promise<Outcome> => {
      const { deadline } = command;
      if (command.op === 'undo') {
        const expected = verified;
        verified = undefined;
        if (!expected || dirty || !matches(expected) || !unchanged(false)) return 'skipped';
        if (!active() || Date.now() >= deadline) return 'expired';
        if (input instanceof HTMLSelectElement) input.selectedIndex = 0;
        else input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (!unchanged(false) || input.value !== '') return 'uncertain';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(resolve => setTimeout(resolve, 120));
        return unchanged(true) ? 'restored' : 'uncertain';
      }
      if (consumed) return 'skipped';
      consumed = true;
      if (!unchanged(true) || !input.willValidate) return 'skipped';
      let value = command.value;
      if (input instanceof HTMLSelectElement) {
        option = options.find(o => optionIds.get(o) === command.value);
        if (!option || option.matches(':disabled') || !field.choices?.some(c => c.id === command.value)) return 'skipped';
        value = option.value;
      } else {
        if ((field.maxLength >= 0 && value.length > field.maxLength) ||
            value.length < input.minLength || input.hasAttribute('pattern')) return 'skipped';
        const probe = input.cloneNode(false) as HTMLInputElement | HTMLTextAreaElement;
        probe.value = value;
        if (probe.value !== value || !probe.validity.valid) return 'skipped';
      }
      if (!active() || Date.now() >= deadline) return 'expired';
      for (const type of ['beforeinput', 'input', 'change']) {
        input.addEventListener(type, observe, { signal, capture: true });
      }
      form?.addEventListener('reset', markDirty, { signal, capture: true });
      if (input instanceof HTMLSelectElement && option) input.selectedIndex = option.index;
      else input.value = value;
      input.dispatchEvent(edit);
      if (!unchanged(false) || !matches(value)) return 'uncertain';
      input.dispatchEvent(change);
      await new Promise(resolve => setTimeout(resolve, 120));
      if (!unchanged(false) || !matches(value) || !input.validity.valid) return 'uncertain';
      verified = value;
      return 'verified';
    };
  }
  const records = new Map<string, ReturnType<typeof track>>();
  const scan: Snapshot = { fields: [], protectedCount: 0, skipped: 0, truncated: false };
  const nodes = document.querySelectorAll('input,textarea,select,[contenteditable=true]');
  const start = performance.now();
  let singleForm = document.forms.length === 1;
  for (let index = 0; index < nodes.length; index++) {
    if (index === 500 || scan.fields.length === 100 || performance.now() - start > 200) {
      scan.truncated = true;
      break;
    }
    const input = nodes[index];
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement ||
        input instanceof HTMLTextAreaElement)) { scan.skipped++; continue; }
    const field = describe(input, crypto.randomUUID());
    if (field === 'protected') scan.protectedCount++;
    else if (!field) scan.skipped++;
    else {
      if (!input.form || input.form !== document.forms[0]) singleForm = false;
      records.set(field.handle, track(input, { ...field }));
      scan.fields.push(field);
    }
  }
  // A mapping requires a complete, distinguishable form. Never include a URL,
  // existing value or opaque page ID in the stored structural fingerprint.
  if (singleForm && !scan.truncated && !scan.skipped && !scan.protectedCount) {
    const shape = scan.fields.map(f => [f.kind, f.label.toLowerCase(), f.section.toLowerCase(),
      f.autocomplete, f.maxLength]);
    const keys = shape.map(parts => JSON.stringify(parts.slice(0, 3)));
    if (new Set(keys).size === keys.length) {
      const form = JSON.stringify(shape);
      await Promise.all(scan.fields.map(async (field, index) => {
        const bytes = new TextEncoder().encode(index + ':' + form);
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        field.fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      }));
    }
  }
  if (!active() || new TextEncoder().encode(JSON.stringify(scan)).length > 262144) return null;
  binding.execute = async command => {
    if (!active() || !command || typeof command.handle !== 'string' ||
        !Number.isSafeInteger(command.deadline) || command.deadline <= Date.now() ||
        command.deadline > Date.now() + 30_000) return 'expired';
    if (command.op === 'apply') {
      if (Object.keys(command).length !== 4 || typeof command.value !== 'string' ||
          !command.value || command.value.length > 1024) return 'expired';
    } else if (command.op !== 'undo' || Object.keys(command).length !== 3) return 'expired';
    binding.attempted = true;
    const operate = records.get(command.handle);
    return operate ? operate(command) : 'skipped';
  };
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
