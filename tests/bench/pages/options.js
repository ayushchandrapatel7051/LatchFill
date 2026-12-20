// Builds long option lists so the scenario pages stay short.
// <select data-range="1-31" data-text="{nn}" data-value="{n}"> appends one
// option per number after any options already written in the page.
// Tokens: {n} 7, {nn} 07, {month} March, {mon} Mar, {MON} MAR, {MONTH} MARCH, {ord} 7th, {yy} 98.
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const fill = (template, n) => template
  .replaceAll('{nn}', String(n).padStart(2, '0'))
  .replaceAll('{n}', String(n))
  .replaceAll('{yy}', String(n % 100).padStart(2, '0'))
  .replaceAll('{ord}', ordinal(n))
  .replaceAll('{MONTH}', (months[n - 1] ?? '').toUpperCase())
  .replaceAll('{month}', months[n - 1] ?? '')
  .replaceAll('{MON}', (months[n - 1] ?? '').slice(0, 3).toUpperCase())
  .replaceAll('{mon}', (months[n - 1] ?? '').slice(0, 3));

for (const select of document.querySelectorAll('select[data-range]')) {
  const [from, to] = select.dataset.range.split('-').map(Number);
  const step = from <= to ? 1 : -1;
  const text = select.dataset.text ?? '{n}';
  const value = select.dataset.value ?? text;
  for (let n = from; step > 0 ? n <= to : n >= to; n += step) {
    select.append(new Option(fill(text, n), fill(value, n)));
  }
}
