import { useId } from 'react';
import { Icon } from './Icon';

type Column<T> = { key: keyof T & string; label: string; max: number; long?: boolean; placeholder?: string };

/** An editable list of small records, such as further degrees or long answers. */
export function Entries<T extends { id: string }>({ title, note, items, columns, most, add, update }: {
  title: string;
  note?: string;
  items: T[];
  columns: Column<T>[];
  most: number;
  /** Text of the add button. */
  add: string;
  update: (items: T[]) => void;
}) {
  const heading = useId();
  const blank = () => ({ id: crypto.randomUUID(), ...Object.fromEntries(columns.map(({ key }) => [key, ''])) }) as T;
  return <div className="entries" role="group" aria-labelledby={heading}>
    <h3 id={heading}>{title}</h3>
    {note && <p className="muted">{note}</p>}
    {items.map((item, index) => <div key={item.id} className="grid-2 custom-row" role="group" aria-label={title + ' ' + (index + 1)}>
      {columns.map(({ key, label, max, long, placeholder }) => {
        const props = { maxLength: max, placeholder, value: item[key] as string,
          onChange: (e: { target: { value: string } }) => update(items.map(x => x.id === item.id ? { ...x, [key]: e.target.value } : x)) };
        return <label key={key} className={long ? 'field wide' : 'field'}><span>{label}</span>
          {long ? <textarea rows={4} {...props} /> : <input {...props} />}</label>;
      })}
      <button type="button" className="btn text small danger" onClick={() => update(items.filter(x => x.id !== item.id))}>Remove</button>
    </div>)}
    <button type="button" className="btn outlined small" disabled={items.length >= most} onClick={() => update([...items, blank()])}>
      <Icon name="plus" />{add}</button>
  </div>;
}

/** Trims every part and drops entries without any text. */
export function tidyEntries<T extends { id: string }>(items: readonly T[]): T[] {
  return items.map(item => Object.fromEntries(Object.entries(item).map(([key, value]) =>
    [key, String(value).replace(/\r\n?/g, '\n').trim()])) as T)
    .filter(item => Object.entries(item).some(([key, value]) => key !== 'id' && value));
}
