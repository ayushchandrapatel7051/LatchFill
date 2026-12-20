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

  const blocked = /user[ _-]?(id|name)|\b(sex|age|income)\b|password|passcode|otp|two.?factor|2fa(?!x)|mfa|identity|beneficiary|emergency|guardian|parent|spouse|relative|reference.?contact|referee|nominee|depend[ae]nt|one.?time|verification|authenticat|security|captcha|credit|debit|card|cvv|cvc|cc-|payment|bank|account|routing|iban|swift|tax|government|national.?id|social.?security|ssn|aadha|passport|licen[cs]e|medical|health|disabil|insurance|diagnos|consent|terms|agree|legal|eligib|citizenship|visa|authoriz|declar|signature|gender|religion|caste|birth|\b(pin(?! ?code\b)|pan|tin|dob)\b/i;
  const unsafeForm = /sign.?in|log.?in|password|payment|checkout|billing|bank|credit.?card/i;
  const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const fullDate = /^(date of birth|dob|d\.?o\.?b\.?|birth ?date|birthday)(\s*\((?:[dmy]{1,4}[/.\- ]){2}[dmy]{1,4}\))?\s*[*:]?$/i;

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
  function headingsFor(input: Control, form: HTMLFormElement | null) {
    return Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]'))
      .filter(h => form?.contains(h) || (!h.closest('form') &&
        !!(h.compareDocumentPosition(form ?? input) & Node.DOCUMENT_POSITION_FOLLOWING)));
  }
  // Some forms use two plain cells per row instead of a native label.
  // A row must contain only a visible text cell and one control cell. The
  // control cell holds one control, or two or three dropdowns beside a
  // date of birth label. Option text inside a dropdown is not stray text.
  function labelFor(input: Control) {
    const labels = input.labels;
    if (labels?.length) return labels.length === 1 ? labels[0] : undefined;
    const cell = input.parentElement;
    const row = cell?.parentElement;
    const text = cell?.previousElementSibling;
    const loose = cell && Array.from(cell.childNodes, node => node.nodeType === Node.TEXT_NODE ? node.textContent ?? '' : '').join('');
    const parts = !!cell && cell.children.length > 1 && cell.children.length <= 3 && text instanceof HTMLElement &&
      Array.from(cell.children).every(child => child instanceof HTMLSelectElement) && fullDate.test(clean(text.innerText));
    if (!cell || !row || !(text instanceof HTMLElement) || text.childElementCount ||
        row.children.length !== 2 || (cell.children.length !== 1 && !parts) ||
        !row.matches('div,tr') || !text.matches('div,td,th,span') ||
        clean(loose ?? '') || text.hasAttribute('contenteditable') ||
        text.hasAttribute('role') || text.hasAttribute('tabindex')) return;
    const a = text.getBoundingClientRect();
    const b = input.getBoundingClientRect();
    if (a.right > b.left || a.bottom <= b.top || a.top >= b.bottom) return;
    return text;
  }

  // Mixed practice forms may have a separate, non-submitting column.
  function isolatedColumn(input: Control, form: HTMLFormElement) {
    const row = input.parentElement?.parentElement;
    const column = row?.parentElement;
    const group = column?.parentElement;
    if (!column || !group || column === form || !form.contains(group) ||
        !group.matches('div') || !column.matches('div') || group.children.length !== 2 ||
        column.children.length < 3 || input.labels?.length ||
        form.hasAttribute('action') || form.hasAttribute('onsubmit') ||
        form.querySelector('button,input[type=submit],input[type=image]') ||
        column.querySelector('input[type=password],input[autocomplete^="cc-"],input[autocomplete=username]')) return false;
    const other = column.nextElementSibling ?? column.previousElementSibling;
    return !!other?.querySelector('input[type=password],input[autocomplete^="cc-"]') &&
      !blocked.test(clean(column.innerText)) && !unsafeForm.test(clean(column.innerText));
  }

  // A mixed address/card form can expose explicitly labelled address and
  // contact fields before a clearly identified card section. Never use this
  // exception for a credential-bearing form or a card field.
  function paymentBoundary(input: Control, label: HTMLElement | undefined,
    form: HTMLFormElement, headings: Element[], autocomplete: string) {
    if (!(label instanceof HTMLLabelElement) || !form.contains(label) || !form.contains(input) ||
        !/^(name|given-name|additional-name|family-name|organization|street-address|address-line[123]|address-level[1-4]|postal-code|country|country-name|email|tel(?:-country-code|-national|-area-code|-local|-local-prefix|-local-suffix|-extension)?)$/i.test(autocomplete)) return;
    const before = (a: Node, b: Node) =>
      !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const rendered = (h: Element) => {
      const rect = h.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2 || h.closest('[hidden],[inert],[aria-hidden=true]')) return false;
      for (let el: Element | null = h; el; el = el.parentElement) {
        const style = getComputedStyle(el);
        if (style.visibility !== 'visible' || Number(style.opacity) < 0.5 ||
            style.clipPath !== 'none' || style.clip !== 'auto') return false;
      }
      return true;
    };
    const addressHeading = headings.filter(h => before(h, input)).at(-1);
    if (!addressHeading || !rendered(addressHeading) ||
        !/^(address|contact|personal|shipping)( form| address| details| information)?$/i.test(clean(addressHeading.textContent ?? ''))) return;
    const payment = headings.filter(h => form.contains(h) && before(input, h));
    const boundary = payment[0];
    if (!boundary || !rendered(boundary) ||
        !/^(credit card|debit card|payment)( details| information| form)?$/i.test(clean(boundary.textContent ?? ''))) return;
    // form.elements includes associated controls outside the form, including
    // hidden controls. Refuse a collection shadowed by a named field.
    const controls = form.elements;
    if (!(controls instanceof HTMLFormControlsCollection) || controls.length > 500) return;
    const fields = Array.from(controls).filter(el =>
      el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement);
    if (fields.some(el => (el instanceof HTMLInputElement && el.type === 'password') ||
        /(?:^|\s)(username|current-password|new-password|one-time-code|webauthn)(?:\s|$)/i.test(clean(el.getAttribute('autocomplete') ?? '')) ||
        /username|user[ _-]?id|password|passcode|otp|sign.?in|log.?in/i.test(el.name + ' ' + el.id))) return;
    const cards = fields.filter(el => /(?:^|\s)cc-/i.test(clean(el.getAttribute('autocomplete') ?? '')));
    if (!cards.length || cards.some(el => !form.contains(el) || !before(boundary, el))) return;
    return boundary;
  }

  function describe(input: Control, handle: string, empty = true) {
    const kind = input instanceof HTMLSelectElement ? 'select' :
      input instanceof HTMLTextAreaElement ? 'textarea' : input.type;
    if (kind === 'password') return 'protected';
    if ((kind !== 'email' && kind !== 'text' && kind !== 'tel' && kind !== 'url' &&
          kind !== 'date' && kind !== 'select' && kind !== 'textarea') ||
        !input.isConnected || input.getRootNode() !== document ||
        input.matches(':disabled,[readonly],[role],[list],[multiple],[aria-readonly=true],[onchange],[oninput]') ||
        // A select is checked below: its first option must be an unselected prompt.
        (empty && !(input instanceof HTMLSelectElement) &&
          (input.value !== '' || ('defaultValue' in input && input.defaultValue !== ''))) || !visible(input)) return;
    const rect = input.getBoundingClientRect();
    for (const factor of [0.2, 0.5, 0.8]) {
      if (document.elementFromPoint(rect.x + rect.width * factor, rect.y + rect.height / 2) !== input) return;
    }
    // aria-labelledby names the field and aria-describedby adds help text. Both
    // may point only at a few plain elements in this document.
    // Help text often points at an error element that does not exist yet, so a
    // missing description is ignored. A missing label part is not.
    function linked(name: string, optional: boolean) {
      const ids = clean(input.getAttribute(name) ?? '').split(' ').filter(Boolean);
      const nodes = ids.map(id => document.getElementById(id)).filter(node => node || !optional);
      if (ids.length > 3 || nodes.some(node => !(node instanceof HTMLElement) || node.contains(input) ||
          !!node.querySelector('input,select,textarea,button,[contenteditable]'))) return;
      return nodes as HTMLElement[];
    }
    const named = input.hasAttribute('aria-labelledby') ? linked('aria-labelledby', false) : [];
    const described = input.hasAttribute('aria-describedby') ? linked('aria-describedby', true) : [];
    if (!named || !described || named.some(node => !visible(node))) return;
    const namedText = clean(named.map(node => node.innerText).join(' '));
    // Hidden help can still warn about the field, so all of it is checked for
    // protected words. Only the visible part is shown as a description.
    const helpAll = clean(described.map(node => node.textContent ?? '').join(' '));
    const help = clean(described.filter(node => node.checkVisibility()).map(node => node.innerText).join(' '));
    if ((named.length && !namedText) || help.length > 160) return;
    const labelNode = named.length ? (input.labels?.length === 1 ? input.labels[0] : undefined) : labelFor(input);
    const hint = 'placeholder' in input ? clean(input.placeholder) : '';
    const aria = clean(input.getAttribute('aria-label') ?? '');
    // Without any label element, linked text, an aria-label or else the
    // placeholder names the field. That is weak evidence, so the matcher never
    // preselects it. A select needs more than a placeholder. Search boxes are
    // left out so they do not crowd the review.
    const labelSource = labelNode ? undefined : named.length ? 'aria-labelledby' : aria ? 'aria-label' : 'placeholder';
    if (labelNode ? !visible(labelNode) : input.labels?.length ||
        (input instanceof HTMLSelectElement && labelSource === 'placeholder') ||
        input.closest('search,[role=search]') ||
        [aria, hint, input.name, input.id].some(s => /search|\bquery\b|^q$/i.test(s))) return;
    // A wrapping label can include options or textarea contents. Read only sibling text.
    const wrapped = (input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement) && input.parentElement === labelNode &&
      labelNode.childElementCount === 1;
    if (labelNode && !wrapped && labelNode.querySelector('textarea,select,[contenteditable]')) return;
    const labelText = !labelNode ? '' : clean(wrapped ? Array.from(labelNode.childNodes, node =>
      node.nodeType === Node.TEXT_NODE ? node.textContent : '').join(' ') : labelNode.innerText);
    if (labelNode && named.length && labelText !== namedText) return;
    const label = labelNode ? labelText : namedText || aria || hint;
    const legend = input.closest('fieldset')?.querySelector(':scope > legend');
    const section = legend instanceof HTMLElement ? clean(legend.innerText) : '';
    const autocomplete = clean(input.getAttribute('autocomplete') ?? '');
    const form = input.form;
    const headings = headingsFor(input, form);
    if (headings.length > 8) return;
    // Read attributes, not properties: a control named "name" or "id" replaces
    // form.name and form.id with an element.
    const cardBoundary = form && paymentBoundary(input, labelNode, form, headings, autocomplete);
    // A date of birth can be one control or day, month and year parts. Parts
    // belong together through a legend, one label shared by at most three
    // controls in the same box, or a heading right before them.
    const part = /^(day|month|year|dd|mm|yyyy|yy)$/i;
    const follows = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    function birthGroup(): [string, Element?] | undefined {
      if (fullDate.test(section)) return [section];
      const box = input.parentElement;
      const controls = (root: ParentNode) => Array.from(root.querySelectorAll('input:not([type=hidden]),select,textarea'));
      if (box && box !== form) {
        const labels = Array.from(box.querySelectorAll('label'));
        const shared = labels[0];
        if (controls(box).length <= 3 && labels.length === 1 && shared && fullDate.test(clean(shared.innerText)) &&
            (!shared.control || controls(box).includes(shared.control))) return [clean(shared.innerText)];
      }
      const heading = headings.filter(h => follows(h, input)).at(-1);
      if (heading && fullDate.test(clean(heading.textContent ?? '')) &&
          controls(document).filter(c => follows(heading, c) && follows(c, input)).length <= 2) {
        return [clean(heading.textContent ?? ''), heading];
      }
    }
    const group = (kind === 'select' || kind === 'text') && part.test(label) ? birthGroup() : undefined;
    const birth = (kind === 'date' || kind === 'select' || kind === 'text') && (fullDate.test(label) || (kind !== 'date' && (
      /^(?:(?:date of birth|dob|birth) (day|month|year)|(day|month|year) of birth)$/i.test(label) ||
      (part.test(label) && (!!group || autocomplete.toLowerCase() === 'bday-' + label.toLowerCase())))));
    const context = [document.title, form?.getAttribute('id') ?? '', form?.getAttribute('name') ?? '', form?.getAttribute('aria-label') ?? '',
      ...headings.filter(h => h !== cardBoundary && !(birth && h === group?.[1])).map(h => h.textContent ?? '')];
    const safeDateKey = (key: string) => birth && /^(dob|birth|birthday|birth[_-]?date|date[_-]?of[_-]?birth)([_-]?(day|month|year|dd|mm|yyyy))?$/i.test(key) ? '' : key;
    const signals = [birth ? '' : label, birth && fullDate.test(section) ? '' : section, hint, autocomplete,
      birth && aria === label ? '' : aria, helpAll, safeDateKey(input.name), safeDateKey(input.id), ...context];
    if (signals.some(s => typeof s !== 'string' || s.length > 160 || /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s)) || context.length > 12) return;
    // Owner decision 2026-12-20: the person's own date of birth may be offered,
    // always unchecked, in a form that also holds password or card fields.
    // Every other signal still protects it, including sign-in or payment
    // titles, headings and buttons. Such forms are never fingerprinted because
    // their password or card fields count as protected.
    if (signals.some(s => blocked.test(clean(s)) || unsafeForm.test(clean(s))) ||
        (form?.querySelector('input[type=password],input[autocomplete^="cc-" i]') &&
          !cardBoundary && !isolatedColumn(input, form) && !birth)) return 'protected';
    if (form) {
      const buttons = form.querySelectorAll('button, input[type=submit]');
      if (buttons.length > 30 || Array.from(buttons).some(node => unsafeForm.test(
          node instanceof HTMLInputElement ? node.value : node.textContent ?? ''))) return 'protected';
    }
    if (input.closest('fieldset')?.parentElement?.closest('fieldset') ||
        form?.matches('[onchange],[oninput]') || input.closest('[onchange],[oninput]')) return;
    if (!label || (aria && aria !== label)) return;
    // Parts grouped by a heading or a shared label carry that text as their section.
    const field: Field = { handle, kind, label, section: birth && group && !fullDate.test(section) ? group[0] : section,
      hint, autocomplete, maxLength: 'maxLength' in input ? input.maxLength : -1 };
    if (cardBoundary) field.mixedPayment = true;
    if (labelSource) field.labelSource = labelSource;
    else if (!input.labels?.length) field.adjacent = true;
    if (help) field.description = help;
    if (input instanceof HTMLSelectElement) {
      // The first option must be an empty prompt: blank, dashes, "Select…",
      // "Choose…", the label itself or a date part such as "Month" or "YYYY".
      const prompt = clean(input.options[0]?.label ?? '').replace(/^[-–—.…*\s]+|[-–—.…*:\s]+$/g, '');
      const promptOnly = !prompt || /^(please )?(select|choose|pick)\b/i.test(prompt) || part.test(prompt) ||
        fullDate.test(prompt) || prompt.toLowerCase() === label.replace(/[\s*:]+$/, '').toLowerCase();
      // A worded prompt may carry a filler value such as "0" or "-1".
      const filler = input.options[0]?.value === '' ||
        (!!prompt && /^(0|-1|-|--|none|null|select|choose)$/i.test(input.options[0]?.value ?? ''));
      if (input.size > 1 || input.options.length > (birth ? 151 : 100) || !input.options.length ||
          (empty && input.selectedIndex !== 0) || !filler || !promptOnly) return;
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
    const label = labelFor(input);
    const options = input instanceof HTMLSelectElement ? Array.from(input.options) : [];
    // A different address heading can change which saved address belongs in
    // the field, even if the new heading still meets the mixed-form rule.
    function mixedHeadingContext() {
      if (!field.mixedPayment) return null;
      const headings = headingsFor(input, form);
      if (headings.length > 8) return null;
      return headings.map(h => [clean(h.textContent ?? ''),
        !!(h.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING)]);
    }
    const signature = () => JSON.stringify([input.id, input.name, input.required, input.inputMode,
      ...['pattern', 'minlength', 'min', 'max', 'step', 'value'].map(k => input.getAttribute(k)),
      form?.getAttribute('action'), form?.getAttribute('method'), options.map(o => [o.label, o.value, o.disabled, o.hidden]),
      mixedHeadingContext()]);
    const original = signature();
    const section = input.closest('fieldset');
    function unchanged(empty: boolean) {
      if (input instanceof HTMLSelectElement && (input.options.length !== options.length ||
          options.some((o, i) => o !== input.options[i]))) return false;
      return active() && input.closest('fieldset') === section && input.form === form && labelFor(input) === label &&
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
        const cleared = input instanceof HTMLSelectElement ? input.selectedIndex === 0 : input.value === '';
        if (!unchanged(false) || !cleared) return 'uncertain';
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
            value.length < input.minLength) return 'skipped';
        // A detached copy keeps the page's own constraints, including pattern,
        // so the browser checks the value before the real field changes.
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
  if (singleForm && !scan.fields.some(field => field.adjacent || field.labelSource || field.mixedPayment || field.description) &&
      !scan.truncated && !scan.skipped && !scan.protectedCount) {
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
