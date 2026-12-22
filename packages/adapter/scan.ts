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

  const blocked = /user[ _-]?(id|name)|\b(sex|age|income)\b|password|passcode|otp|two.?factor|2fa(?!x)|mfa|identity|beneficiary|emergency|guardian|parent|spouse|relative|reference.?contact|referee|nominee|depend[ae]nt|one.?time|verification|authenticat|security|captcha|credit|debit|card|cvv|cvc|cc-|payment|bank|account|routing|iban|swift|tax|government|national.?id|social.?security|ssn|aadha|passport|licen[cs]e|medical|health|disabil|insurance|diagnos|consent|terms|agree|legal|eligib|citizenship|visa|authoriz|declar|signature|gender|religion|caste|ethnic|\brace\b|veteran|sexual|pronouns?|criminal|convict|felony|pregnan|sponsorship|birth|\b(pin(?! ?code\b)|pan|tin|dob)\b/i;
  const unsafeForm = /sign.?in|log.?in|password|payment|checkout|billing|bank|credit.?card/i;
  // Another person's details. Family words count anywhere, including the page
  // title. Role words such as "Supervisor" also name jobs, so they count only
  // in the field's own text and inside its form.
  const family = /\b(?:child|children|kids?|sons?|daughters?|bab(?:y|ies)|infants?|toddlers?|siblings?|brothers?|sisters?|father|mother|husband|wife|grand(?:parent|father|mother|son|daughter|child)s?|step(?:son|daughter|child|father|mother|parent)s?|next of kin|family members?)\b/i;
  const roles = /\b(?:supervisor|(?:line|reporting|hiring|direct|your) manager|manager'?s|recommender|co-?applicant|joint applicant|(?:second|other|additional) applicant|witness|co-?signer|guarantor|recipient|friend|colleague|roommate|landlord)s?\b/i;
  // Headings that often introduce someone else without a family or role word.
  // They leave the answer available but unchecked, because the same wording can
  // also title a form about the user, such as "Patient registration".
  const others = /\b(?:references?|referrals?|referr(?:ed|er|ing)|nominat(?:e|ed|ing|ions?)|patients?|passengers?|travell?ers?|guests?|team ?(?:members?|mates?)|employees?|clients?|partners?|physicians?|doctors?|tenants?|occupants?|players?|honou?rees?|tutors?|pupils?|carers?|caregivers?|buyers?|sellers?|trustees?|directors?|co-?authors?|mentors?|advis[eo]rs?|contact person|employer contact|head of|wards?|kin|who (?:should|can|do|may) we|deceased|gift|person (?:you|being|with|who)|someone else|on behalf of|household|crew|second|third|2nd|3rd|next|additional|alternat(?:e|ive)|other|another)\b/i;
  // Plain wording that introduces someone else even when it is not bold.
  const spoken = /\bperson (?:you|being|who)\b|\bsomeone else\b|\bon behalf of\b/i;
  const otherPerson = /guardian|parent|spouse|relative|emergency|nominee|beneficiary|depend[ae]nt|referee|next of kin/i;
  const numbered = /^(?!(?:step|part|section|page|stage|phase)\b)\D*[a-z]\D*\d+$/i;
  // Every word of a section heading must be one of these before the section
  // counts as asking about the user. Unknown wording is confirmed, not guessed.
  const selfWords = /^(?:about|you|yourself|tell|us|your|my|the|a|and|or|of|for|personal|contact|basic|general|primary|main|applicants?|candidate|participant|attendee|registrant|volunteer|student|academic|education|educational|qualifications?|college|university|work|employment|professional|career|job|teaching|faculty|research|researcher|home|current|permanent|mailing|postal|residential|address|location|profile|name|email|phone|details?|information|info|data|history|background|experience|skills?|links?|online|social|preferences?|availability|registration|application|form|message|date|birth)$/i;
  const aboutUser = (s: string) => {
    const words = s.replace(/^(?:(?:step|part|section|page) ?\w{1,3}(?: of \d+)?|\d+[.)]|[a-z][.)])[\s:.–-]*/i, '')
      .replace(/\((?:required|optional)\)/gi, ' ').split(/[^\p{L}\p{N}'’]+/u).filter(Boolean);
    return !words.length || words.every(word => selfWords.test(word));
  };
  // Owner decision 2026-12-21: card and payment wording around a form no longer
  // protects the whole form. Card fields stay protected by their own text, their
  // legend or the heading right above them. Other fields start unchecked.
  const paymentWords = /credit|debit|\bcards?\b|cardholder|cvv|cvc|\bcc-|\bpay(?:ments?)?\b|checkout|billing/gi;
  const notPayment = /\b(?:id|identity|report|student|membership|library|business|voter|health|insurance)\s?cards?\b/i;
  const cardSection = /credit|debit|\bcards?\b|cardholder|cvv|cvc|\bcc-|\bpayments?\b/i;
  const cardField = /expir|valid (?:thru|through|until)|security code|\bcsc\b/i;
  const waive = (s: string) => notPayment.test(s) ? s : s.replace(paymentWords, ' ');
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
  const optionIds = new WeakMap<HTMLOptionElement | HTMLInputElement, string>();
  // The scan runs in one go, so the page cannot change under this list. It is
  // dropped afterwards and every check before a write reads the page again.
  const allHeadings = () => Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]'));
  let headingCache: Element[] | undefined = allHeadings();
  function headingsFor(input: Control, form: HTMLFormElement | null) {
    return (headingCache ?? allHeadings())
      .filter(h => form?.contains(h) || (!h.closest('form') &&
        !!(h.compareDocumentPosition(form ?? input) & Node.DOCUMENT_POSITION_FOLLOWING)));
  }
  const follows = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  // Both lists below are in document order, so search instead of comparing every node.
  function lastBefore<T extends Node>(nodes: T[], target: Node) {
    let low = 0, high = nodes.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (follows(nodes[middle]!, target)) low = middle + 1; else high = middle;
    }
    return { node: nodes[low - 1], next: low };
  }
  // Bold or larger text can work as a heading without a heading element, such
  // as a styled "Child details" line. Text that labels the control beside it,
  // or that asks a radio or checkbox question, is not a heading. Cached for the
  // scan only, so every check before a write reads the page again.
  let captionCache: Map<Element, HTMLElement[]> | undefined = new Map();
  function captionsIn(form: HTMLFormElement | null) {
    const root = form ?? document.body;
    const known = captionCache?.get(root);
    if (known) return known;
    const base = parseFloat(getComputedStyle(root).fontSize);
    const controls = Array.from(root.querySelectorAll<HTMLElement>('input:not([type=hidden]),select,textarea'));
    const found = Array.from(root.querySelectorAll<HTMLElement>('p,div,span,strong,b,big,font,dt,th,td,li')).slice(0, 2000)
      .filter(node => {
        if (node.childElementCount) return false;
        const text = clean(node.textContent ?? '');
        const told = spoken.test(text) && text.length <= 160;
        if (text.length < 2 || !/\p{L}{2}/u.test(text) || (!told && (text.length > 80 || text.split(' ').length > 8)) ||
            /^\W*(?:required|optional)\W*$/i.test(text) || (!form && node.closest('form')) ||
            node.closest('label,button,a,legend,h1,h2,h3,h4,h5,h6,[role=heading],[role=alert],[aria-live]')) return false;
        const style = getComputedStyle(node);
        if (!(told || Number(style.fontWeight) >= 600 || parseFloat(style.fontSize) >= base * 1.2) || !node.checkVisibility()) return false;
        const next = node.nextElementSibling ?? node.parentElement?.nextElementSibling;
        if (next && (next.matches('input,select,textarea') ||
            (!next.matches('label') && next.querySelector('input,select,textarea') && !next.querySelector('label')))) return false;
        return !controls[lastBefore(controls, node).next]?.matches('[type=radio],[type=checkbox]');
      });
    captionCache?.set(root, found);
    return found;
  }
  function captionFor(input: Control, form: HTMLFormElement | null) {
    return lastBefore(captionsIn(form), input).node;
  }
  // The heading right above a control, real or visual.
  function governingFor(input: Control, form: HTMLFormElement | null): Element | undefined {
    const heading = headingsFor(input, form).filter(h => follows(h, input)).at(-1);
    const caption = captionFor(input, form);
    return caption && (!heading || follows(heading, caption)) ? caption : heading;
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

  // Radio buttons with one name are one question. Its first button stands for the
  // group. The question must be stated by the group itself: an ARIA label, the
  // legend of a fieldset holding nothing else, or plain text right before the buttons.
  type Choice = { radios: HTMLInputElement[]; options: HTMLElement[]; text: string; node?: HTMLElement; legend?: true };
  function choiceFor(input: HTMLInputElement): Choice | undefined {
    if (!input.name) return;
    const radios = (Array.from(document.querySelectorAll('input[type=radio]')) as HTMLInputElement[])
      .filter(radio => radio.name === input.name && radio.form === input.form);
    const options = radios.map(radio => radio.labels?.length === 1 ? radio.labels[0]! : undefined)
      .filter((label): label is HTMLLabelElement => !!label);
    if (radios[0] !== input || radios.length < 2 || radios.length > 12 || options.length !== radios.length) return;
    const only = (root: Element) => radios.every(radio => root.contains(radio)) &&
      Array.from(root.querySelectorAll('input:not([type=hidden]),select,textarea')).every(el => radios.includes(el as HTMLInputElement));
    const group = input.closest<HTMLElement>('[role=radiogroup]');
    if (group && only(group)) {
      const ids = clean(group.getAttribute('aria-labelledby') ?? '').split(' ').filter(Boolean);
      const [node] = ids.map(id => document.getElementById(id));
      if (ids.length === 1 && node && !options.some(option => option.contains(node))) {
        return { radios, options, text: clean(node.innerText), node };
      }
      const aria = clean(group.getAttribute('aria-label') ?? '');
      if (!ids.length && aria) return { radios, options, text: aria };
    }
    const fieldset = input.closest('fieldset');
    const legend = fieldset?.querySelector<HTMLElement>(':scope > legend');
    if (fieldset && legend && only(fieldset)) return { radios, options, text: clean(legend.innerText), node: legend, legend: true };
    // The smallest box around every button and its label.
    let box: Element | null = input.parentElement;
    while (box && ![...radios, ...options].every(node => box!.contains(node))) box = box.parentElement;
    if (!box) return;
    let first: Element = options[0]!.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING ? options[0]! : input;
    while (first.parentElement && first.parentElement !== box) first = first.parentElement;
    const outer = box.parentElement;
    const node = first.previousElementSibling ?? (only(box) ? box.previousElementSibling ??
      (outer && outer !== document.body && only(outer) ? outer.previousElementSibling : null) : null);
    if (!(node instanceof HTMLElement) || !node.matches('label,p,span,div,strong,b,h2,h3,h4,h5,h6,dt,th,td') ||
        node.querySelector('input,select,textarea,button,a,[contenteditable]') ||
        (node instanceof HTMLLabelElement && node.control && !radios.includes(node.control as HTMLInputElement))) return;
    return { radios, options, text: clean(node.innerText), node };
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

  // Controls that submit together: the form's own controls, including those
  // placed elsewhere with the form attribute, or every control without a form.
  // Read fresh on every check so a later association is noticed.
  type Submitter = Control | HTMLButtonElement;
  function scope(form: HTMLFormElement | null) {
    return (Array.from(document.querySelectorAll('input,select,textarea,button')) as Submitter[])
      .filter(el => el.form === form || !!form?.contains(el));
  }
  // A one-time code field protects only itself: verification codes often sit in
  // ordinary forms such as F01.
  const credential = (el: Submitter) => (el instanceof HTMLInputElement && el.type === 'password') ||
    /(?:^|\s)(?:current|new)-password(?:\s|$)/i.test(el.getAttribute('autocomplete') ?? '');
  const card = (el: Submitter) => /(?:^|\s)cc-/i.test(el.getAttribute('autocomplete') ?? '') ||
    /card|cvv|cvc|\bcc[-_]?(?:num|number|exp|csc)/i.test([el.getAttribute('name'), el.id,
      el.getAttribute('aria-label'), el.getAttribute('placeholder')].join(' '));

  function describe(input: Control, handle: string, empty = true) {
    const kind = input instanceof HTMLSelectElement ? 'select' :
      input instanceof HTMLTextAreaElement ? 'textarea' : input.type;
    if (kind === 'password') return 'protected';
    const choice = kind === 'radio' ? choiceFor(input as HTMLInputElement) : undefined;
    if ((kind !== 'email' && kind !== 'text' && kind !== 'tel' && kind !== 'url' && kind !== 'number' &&
          kind !== 'date' && kind !== 'select' && kind !== 'textarea' && !(kind === 'radio' && choice)) ||
        !input.isConnected || input.getRootNode() !== document ||
        input.matches(':disabled,[readonly],[role],[list],[multiple],[aria-readonly=true],[onchange],[oninput]') ||
        // A select is checked below: its first option must be an unselected prompt.
        (empty && !choice && !(input instanceof HTMLSelectElement) &&
          (input.value !== '' || ('defaultValue' in input && input.defaultValue !== '') || input.validity.badInput)) ||
        (!choice && !visible(input))) return;
    if (choice) {
      // Sites often hide the native button and style its label, so the label is
      // what must be visible and on top.
      if ((empty && choice.radios.some(radio => radio.checked || radio.defaultChecked)) ||
          choice.radios.some(radio => radio.matches(':disabled,[role],[onchange],[oninput],[onclick]') || radio.closest('[hidden],[inert]')) ||
          (choice.node && !visible(choice.node)) || choice.options.some((option, i) => {
            const r = option.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return !visible(option) || !(hit && (option.contains(hit) || hit === choice.radios[i]));
          })) return;
    } else {
      const rect = input.getBoundingClientRect();
      for (const factor of [0.2, 0.5, 0.8]) {
        if (document.elementFromPoint(rect.x + rect.width * factor, rect.y + rect.height / 2) !== input) return;
      }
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
    const labelNode = choice ? undefined : named.length ? (input.labels?.length === 1 ? input.labels[0] : undefined) : labelFor(input);
    const hint = 'placeholder' in input ? clean(input.placeholder) : '';
    const aria = choice ? '' : clean(input.getAttribute('aria-label') ?? '');
    // Without any label element, linked text, an aria-label or else the
    // placeholder names the field. That is weak evidence, so the matcher never
    // preselects it. A select needs more than a placeholder. Search boxes are
    // left out so they do not crowd the review.
    const labelSource = labelNode || choice ? undefined : named.length ? 'aria-labelledby' : aria ? 'aria-label' : 'placeholder';
    if (labelNode ? !visible(labelNode) : (!choice && input.labels?.length) ||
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
    const label = choice ? choice.text : labelNode ? labelText : namedText || aria || hint;
    // A legend that asks the radio question itself leaves the section to an outer fieldset.
    const fieldset = choice?.legend ? input.closest('fieldset')?.parentElement?.closest('fieldset') : input.closest('fieldset');
    const legend = fieldset?.querySelector(':scope > legend');
    const section = legend instanceof HTMLElement ? clean(legend.innerText) : '';
    const autocomplete = clean(input.getAttribute('autocomplete') ?? '');
    const form = input.form;
    const headings = headingsFor(input, form);
    if (headings.length > 8) return;
    // A date of birth can be one control or day, month and year parts. Parts
    // belong together through a legend, one label shared by at most three
    // controls in the same box, or a heading right before them.
    const part = /^(day|month|year|dd|mm|yyyy|yy)$/i;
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
    // Read attributes, not properties: a control named "name" or "id" replaces
    // form.name and form.id with an element.
    const owner = [form?.getAttribute('id') ?? '', form?.getAttribute('name') ?? '', form?.getAttribute('aria-label') ?? ''];
    const sections = headings.filter(h => !(birth && h === group?.[1]));
    const inForm = sections.filter(h => form?.contains(h)).map(h => h.textContent ?? '');
    const context = [document.title, ...owner, ...sections.map(h => h.textContent ?? '')];
    const safeDateKey = (key: string) => birth && /^(dob|birth|birthday|birth[_-]?date|date[_-]?of[_-]?birth)([_-]?(day|month|year|dd|mm|yyyy))?$/i.test(key) ? '' : key;
    const own = [birth ? '' : label, birth && fullDate.test(section) ? '' : section, hint, autocomplete,
      birth && aria === label ? '' : aria, helpAll, safeDateKey(input.name), safeDateKey(input.id),
      ...(choice ? choice.options.map(option => clean(option.innerText)) : [])];
    if ([...own, ...context].some(s => typeof s !== 'string' || s.length > 160 || /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s)) || context.length > 12) return;
    const strict = (s: string) => blocked.test(s) || unsafeForm.test(s);
    const relaxed = context.map(s => waive(clean(s)));
    // The heading right above the field names its section, so a card section
    // heading protects the fields under it.
    const governing = headings.filter(h => !!(h.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1);
    if (own.some(s => strict(clean(s)) || family.test(clean(s)) || roles.test(clean(s))) ||
        [label, aria, input.name, input.id].some(s => cardField.test(clean(s))) ||
        relaxed.some(strict) || context.some(s => family.test(clean(s))) ||
        [...owner, ...inForm].some(s => roles.test(clean(s))) ||
        cardSection.test(clean(governing?.textContent ?? ''))) return 'protected';
    // A visual heading protects its fields when it names another person. Only
    // the one right above counts: bold text elsewhere may be a question.
    const caption = clean(captionFor(input, form)?.textContent ?? '');
    if (caption && caption !== label && (family.test(caption) || roles.test(caption) || otherPerson.test(caption))) return 'protected';
    const controls = scope(form);
    const buttons = form ? controls.filter(el => el instanceof HTMLButtonElement ||
      (el instanceof HTMLInputElement && (el.type === 'submit' || el.type === 'image'))) : [];
    const pressed = buttons.map(el => clean(el instanceof HTMLInputElement ? el.value || el.alt : el.textContent ?? ''));
    if (buttons.length > 30 || pressed.some(s => unsafeForm.test(waive(s)))) return 'protected';
    // Owner decision 2026-12-20: the person's own date of birth may be offered,
    // always unchecked, in a form that also holds password fields. Every other
    // signal still protects it, including sign-in titles, headings and buttons.
    // A password placed outside the form with the form attribute counts too.
    if (controls.some(credential) && !(form && isolatedColumn(input, form)) && !birth) return 'protected';
    const payment = controls.some(card) || relaxed.some((s, i) => s !== clean(context[i]!)) ||
      pressed.some(s => waive(s) !== s);
    if (fieldset?.parentElement?.closest('fieldset') ||
        form?.matches('[onchange],[oninput]') || input.closest('[onchange],[oninput]')) return;
    if (!label || (aria && aria !== label)) return;
    // Parts grouped by a heading or a shared label carry that text as their section.
    const field: Field = { handle, kind, label, section: birth && group && !fullDate.test(section) ? group[0] : section,
      hint, autocomplete, maxLength: 'maxLength' in input ? input.maxLength : -1 };
    if (payment) field.mixedPayment = true;
    if (labelSource) field.labelSource = labelSource;
    else if (!choice && !input.labels?.length) field.adjacent = true;
    if (help) field.description = help;
    if (choice) {
      field.choices = choice.radios.map((radio, i) => {
        const id = optionIds.get(radio) ?? crypto.randomUUID();
        optionIds.set(radio, id);
        return { id, text: clean(choice.options[i]!.innerText) };
      });
      if (field.choices.some(c => !c.text || c.text.length > 120) ||
          new Set(field.choices.map(c => c.text.toLowerCase())).size !== field.choices.length) return;
    }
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
    const radios = field.kind === 'radio' ? choiceFor(input as HTMLInputElement)?.radios ?? [] : [];
    const caption = captionFor(input, form);
    // A changed heading can mean the form now asks about someone else, or about
    // another address, even when the new wording is not protected.
    function headingContext() {
      const headings = headingsFor(input, form);
      if (headings.length > 8) return null;
      return headings.map(h => [clean(h.textContent ?? ''),
        !!(h.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING)]);
    }
    const signature = () => JSON.stringify([input.id, input.name, input.required, input.inputMode,
      ...['pattern', 'minlength', 'min', 'max', 'step', 'value'].map(k => input.getAttribute(k)),
      form?.getAttribute('action'), form?.getAttribute('method'), options.map(o => [o.label, o.value, o.disabled, o.hidden]),
      radios.map(r => [r.value, r.disabled, r.isConnected]),
      headingContext(), caption?.isConnected && clean(caption.textContent ?? '')]);
    const original = signature();
    const section = input.closest('fieldset');
    function same(empty: boolean) {
      if (input instanceof HTMLSelectElement && (input.options.length !== options.length ||
          options.some((o, i) => o !== input.options[i]))) return false;
      return active() && input.closest('fieldset') === section && input.form === form && labelFor(input) === label &&
        original === signature() && JSON.stringify(describe(input, field.handle, empty)) === JSON.stringify(field);
    }
    // The page may have been scrolled since the scan, above all beside the side
    // panel. Bring the field back and repeat every check, including that it is
    // on screen and uncovered. A field that really changed still fails.
    function unchanged(empty: boolean) {
      if (same(empty)) return true;
      if (!active() || !input.isConnected) return false;
      (radios[0]?.labels?.[0] ?? input).scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      return same(empty);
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
      if (field.kind === 'radio') {
        const chosen = radios.find(radio => optionIds.get(radio) === command.value);
        if (!chosen) return 'skipped';
        if (!active() || Date.now() >= deadline) return 'expired';
        // Frameworks listen for the click, so press the button as a person would.
        // A pressed button cannot be reliably cleared again, so undo skips it.
        chosen.click();
        await new Promise(resolve => setTimeout(resolve, 120));
        return chosen.checked && unchanged(false) ? 'verified' : 'uncertain';
      }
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
  // Reasons to leave a matching answer unchecked. They describe the whole form,
  // so they are set once per scan and are not part of the per-field recheck.
  const labelText = (el: Submitter) => clean(('labels' in el && el.labels?.[0]?.textContent) || '').replace(/[\s*:]+$/, '').toLowerCase();
  const groups = new Map<HTMLFormElement | null, { controls: Control[]; labels: string[]; first: Element | undefined }>();
  function groupOf(form: HTMLFormElement | null) {
    const known = groups.get(form);
    if (known) return known;
    const controls = scope(form).filter((el): el is Control => !(el instanceof HTMLButtonElement) &&
      !['hidden', 'submit', 'button', 'image', 'reset', 'radio', 'checkbox', 'file'].includes(el.type) && el.checkVisibility());
    const group = { controls, labels: controls.map(labelText), first: controls[0] && governingFor(controls[0], form) };
    groups.set(form, group);
    return group;
  }
  function cautions(input: Control, field: Field) {
    const form = input.form;
    const { controls, labels, first } = groupOf(form);
    const governing = governingFor(input, form);
    const text = clean(governing?.textContent ?? '');
    // The first group may sit right under the form's own title. Later groups
    // must use wording that asks about the user.
    if (text && text.length <= 160 && text !== field.label && !fullDate.test(text) &&
        (others.test(text) || numbered.test(text) || (governing !== first && !aboutUser(text)))) field.about = text;
    const label = labelText(input);
    const legend = input.closest('fieldset');
    if (label && controls.some((el, i) => labels[i] === label && el !== input && el.type === input.type &&
        el.closest('fieldset') === legend && governingFor(el, form) === governing)) field.repeated = true;
    if (field.kind === 'radio') return;
    // A number saved with "+" would repeat the code chosen in a picker beside it.
    const at = controls.indexOf(input);
    if ([controls[at - 1], controls[at + 1]].some(el => el && (
      /\b(?:country|dial(?:l?ing)?|isd|phone) ?code\b/.test(labelText(el) || clean(el.getAttribute('aria-label') ?? '').toLowerCase()) ||
      (el instanceof HTMLSelectElement && Array.from(el.options).some(o => /\+\d{1,3}\b/.test(o.label)))))) field.dialCode = true;
  }
  const records = new Map<string, ReturnType<typeof track>>();
  const scan: Snapshot = { fields: [], protectedCount: 0, skipped: 0, truncated: false };
  const nodes = document.querySelectorAll('input,textarea,select,[contenteditable=true]');
  const start = performance.now();
  let singleForm = document.forms.length === 1;
  const seenRadios = new Map<HTMLFormElement | null, Set<string>>();
  for (let index = 0; index < nodes.length; index++) {
    if (index === 500 || scan.fields.length === 100 || performance.now() - start > 200) {
      scan.truncated = true;
      break;
    }
    const input = nodes[index];
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement ||
        input instanceof HTMLTextAreaElement)) { scan.skipped++; continue; }
    // Count a group of buttons once, at its first button.
    if (input.type === 'radio' && input.name) {
      const names = seenRadios.get(input.form) ?? new Set();
      seenRadios.set(input.form, names);
      if (names.has(input.name)) continue;
      names.add(input.name);
    }
    const field = describe(input, crypto.randomUUID());
    if (field === 'protected') scan.protectedCount++;
    else if (!field) scan.skipped++;
    else {
      if (!input.form || input.form !== document.forms[0]) singleForm = false;
      records.set(field.handle, track(input, { ...field }));
      cautions(input, field);
      scan.fields.push(field);
    }
  }
  headingCache = undefined;
  captionCache = undefined;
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
          !command.value || command.value.length > 5000) return 'expired';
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
