import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, Plus } from 'lucide-react';
import { cx } from '../../ui';
import { TODAY, cents, dayName, money } from './model';
import { keyOf, openerOf, resolve, useEditor, useReport } from './state';

/* The Daily Report's shared parts. Every key, box, row and open item on the page is one of these. */

export function Key({ children, onClick, blue, on = 'sheet', wide, disabled, danger, label }: { children: ReactNode; onClick: () => void; blue?: boolean; on?: 'sheet' | 'stone' | 'foot'; wide?: boolean; disabled?: boolean; danger?: boolean; label?: string }) {
  return (
    <button type="button" className={cx('rep-key', `rep-key--${on}`, blue && 'is-blue', wide && 'is-wide', danger && 'is-danger')} disabled={disabled} onClick={() => onClick()} aria-label={label} title={label}>
      {children}
    </button>
  );
}
export const PlusKey = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="rep-key rep-key--plus" aria-label={label} title={label} onClick={() => onClick()}><Plus size={16} strokeWidth={1.75} aria-hidden /></button>
);
export const Tag = ({ children }: { children: ReactNode }) => <span className="rep-tag">{children}</span>;

/** A name. One too long for its line takes a second at the same size, so it can always be read. */
export const Fit = ({ children }: { children: string }) => <span className="rep-fit" title={children}>{children}</span>;

/* An open item */

/** Any line, open: its name and figure, its keys under the figure, then what is behind it. */
export function Open({ id, title, amount, red, about, keys, look, printed, wide, children }: { id: string; title?: string; amount?: string; red?: boolean; about?: ReactNode; keys?: ReactNode; /** What the Store Close printed, only while the figure is not that any more. */ printed?: string | null; /** Keys that only show something: a view-only sign-in has them too. */ look?: ReactNode; wide?: boolean; children?: ReactNode }) {
  const r = useReport();
  const at = resolve(r.day, id), opener = r.openers[at.split(':')[0]];
  const editable = !r.viewOnly && !!opener?.Form && !opener.fixed?.(r.day, keyOf(at));
  const base = r.tab === 'register' && r.path.length === 1;
  return (
    <article className={cx('rep-open', wide && 'is-wide')}>
      <BackKey />
      <header className="rep-open__head">
        <h3 className="rep-open__title"><Fit>{title ?? opener?.title(r.day, keyOf(at)) ?? ''}</Fit></h3>
        {amount !== undefined && <span className={cx('rep-open__amount', red && 'is-red')}>{amount}</span>}
      </header>
      {(about || keys || look || editable || !base) && <div className="rep-open__keys">
        <span className="rep-open__about">{about}</span>
        {!r.viewOnly && keys}
        {look}
        {editable && <Key onClick={r.edit}>{opener?.word?.(r.day, keyOf(at)) ?? 'Edit'}</Key>}
        {!base && <Key onClick={r.close}>Close</Key>}
      </div>}
      {printed && <Under rows={[['Store Close', printed]]} />}
      {children}
    </article>
  );
}
function BackKey() {
  const r = useReport();
  if (r.path.length < 2) return null;
  const ref = r.path[r.path.length - 2];
  const name = openerOf(r.openers, r.day, ref)?.title(r.day, keyOf(resolve(r.day, ref)));
  return <div className="rep-open__back"><Key label={`Back to ${name}`} onClick={r.back}><ChevronLeft size={14} strokeWidth={2.25} aria-hidden />{name}</Key></div>;
}

export interface Col { head: string; num?: boolean; width?: number; mono?: boolean }
export interface TRow { key: string; cells: ReactNode[]; open?: () => void; struck?: boolean; /** What the rows above it come to, when more stands under it. */ total?: boolean; /** A key of its own at the end of the row. */ act?: ReactNode }
/** The rows inside an open item. A row that opens something is a button; the rest are plain. */
export function Table({ cols, rows, title, total }: { cols: Col[]; rows: TRow[]; title?: string; total?: ReactNode[] }) {
  const grid = { gridTemplateColumns: cols.map((c) => (c.width ? `${c.width}px` : 'minmax(0, 1fr)')).join(' ') };
  const acts = rows.some((r) => r.act);
  const cell = (c: ReactNode, i: number) => <span key={i} className={cx(cols[i].num && 'is-num', cols[i].mono && 'rep-mono')}>{c}</span>;
  return (
    <div className={cx('rep-table', acts && 'has-acts')}>
      {title && <h4 className="rep-small">{title}</h4>}
      {cols.some((c) => c.head) && <div className="rep-table__heads rep-small" style={grid}>{cols.map((c, i) => <span key={i} className={cx(c.num && 'is-num')}>{c.head}</span>)}</div>}
      {rows.map((r) => {
        const row = r.open
          ? <button key={r.key} type="button" className={cx('rep-table__row', r.total && 'rep-table__total', r.struck && 'is-struck')} style={grid} onClick={r.open}>{r.cells.map(cell)}</button>
          : <div key={r.key} className={cx('rep-table__row', r.struck && 'is-struck')} style={grid}>{r.cells.map(cell)}</div>;
        return r.act ? <div key={r.key} className="rep-table__act">{row}{r.act}</div> : row;
      })}
      {total && <div className="rep-table__row rep-table__total" style={grid}>{total.map(cell)}</div>}
    </div>
  );
}
/** Names at the left, figures at the right: what a figure is made of. `total` is what they come to, under them. */
export function Facts({ title, rows, total }: { title?: string; rows: { name: ReactNode; value: ReactNode; open?: () => void }[]; total?: ReactNode }) {
  return <Table title={title} cols={[{ head: '' }, { head: '', num: true, width: 128 }]} rows={rows.map((r, i) => ({ key: String(i), cells: [r.name, r.value], open: r.open }))} total={total === undefined ? undefined : ['Total', total]} />;
}
/** What is said in words stands right after its name. Only money goes to the right edge. */
export function Words({ title, rows }: { title?: string; rows: { name: string; value: ReactNode; open?: () => void }[] }) {
  return (
    <div className="rep-table">
      {title && <h4 className="rep-small">{title}</h4>}
      {rows.map((r) => (r.open
        ? <button key={r.name} type="button" className="rep-table__row rep-words" onClick={r.open}><span>{r.name}</span><span>{r.value}</span></button>
        : <div key={r.name} className="rep-table__row rep-words"><span>{r.name}</span><span>{r.value}</span></div>))}
    </div>
  );
}
export const NoteText = ({ title, children }: { title?: string; children: string }) => <div className="rep-table">{title && <h4 className="rep-small">{title}</h4>}<p className="rep-note">{children}</p></div>;
/** A check's number, the same small figures wherever it stands. */
export const Chk = ({ no }: { no?: string }) => (no ? <span className="rep-mono rep-line__check">CHK {no}</span> : null);
export const Sides = ({ children }: { children: ReactNode }) => <div className="rep-sides">{children}</div>;

/* Editing */

export type BoxKind = 'money' | 'signed' | 'gallons' | 'whole' | 'text' | 'note';
export interface Box {
  key: string;
  name: string;
  kind: BoxKind;
  value: string;
  /** Said under the box in red when it stops a save. */
  check?: (value: string, all: Record<string, string>) => string | null;
  optional?: boolean;
  full?: boolean;
  /** Starts a row of its own pair. */
  first?: boolean;
  /** Names it offers while he types. */
  names?: string[];
}
/** A comma belongs only where thousands end: 1,250 is a figure, 12,50 and 1,1503107 are not. */
export const asNumber = (text: string): number | null => {
  const said = text.replace(/[$\s]/g, '').replace(/^[−–]/, '-');
  if (said.includes(',') && !/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(said)) return null;
  const t = said.replace(/,/g, '');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
};
/** What is wrong with a typed figure, in a word or two; null when it can be saved. */
export function wrong(box: Box, value: string, all: Record<string, string>): string | null {
  const said = box.check?.(value, all) ?? null;
  if (said) return said;
  if (!value.trim()) return box.optional || box.kind === 'text' || box.kind === 'note' ? (box.optional || box.kind === 'note' ? null : 'Needed') : 'Needed';
  if (box.kind === 'text' || box.kind === 'note') return null;
  const n = asNumber(value);
  if (n === null) return 'Not a number';
  if (box.kind !== 'signed' && n < 0) return 'Cannot be below zero';
  if (box.kind === 'whole' && !Number.isInteger(n)) return 'Whole number';
  if (box.kind !== 'whole' && cents(n) !== n) return 'Two decimals at most';
  return null;
}

export function Field({ box, value, error, onChange, onPick, onLeave, autoFocus, side }: { box: Pick<Box, 'name' | 'kind' | 'full' | 'first' | 'names'>; value: string; error?: string | null; onChange: (v: string) => void; onPick?: (v: string) => void; onLeave?: () => void; autoFocus?: boolean; side?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const [offers, setOffers] = useState(false);
  const [at, setAt] = useState(-1);
  useLayoutEffect(() => { if (autoFocus) { input.current?.focus({ preventScroll: true }); input.current?.select(); } }, []); // eslint-disable-line
  const typed = value.trim().toLowerCase();
  const starts = (n: string) => (n.toLowerCase().startsWith(typed) ? 0 : 1);
  const names = offers && box.names && !box.names.some((n) => n.toLowerCase() === typed) ? box.names.filter((n) => n.toLowerCase().includes(typed)).sort((a, b) => starts(a) - starts(b)).slice(0, 8) : [];
  const pick = (n: string) => { onChange(n); onPick?.(n); setOffers(false); setAt(-1); };
  const shared = { id, value, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-e` : undefined, onChange: (e: { target: { value: string } }) => { setOffers(true); setAt(e.target.value.trim() ? 0 : -1); onChange(e.target.value); } };
  return (
    <div className={cx('rep-field', side && 'is-side', box.full && 'is-full', box.first && 'is-first', error && 'is-wrong')}>
      <label htmlFor={id}>{box.name}</label>
      {box.kind === 'note'
        ? <textarea ref={input} rows={4} {...shared} />
        : (
          <span className="rep-box">
            {(box.kind === 'money' || box.kind === 'signed') && <i aria-hidden>$</i>}
            <input
              ref={input} type="text" autoComplete="off" inputMode={box.kind === 'text' ? undefined : box.kind === 'whole' ? 'numeric' : 'decimal'} {...shared}
              onBlur={() => { setOffers(false); onLeave?.(); }}
              onKeyDown={(e) => {
                if (!names.length) { if (e.key === 'ArrowDown' && box.names && !value) { e.preventDefault(); setOffers(true); } return; }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : names.length) + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % names.length); }
                // Return takes the one picked out. Tab does too when it is the only one left. What he typed stays only when nothing matches.
                else if (at >= 0 && (e.key === 'Enter' || (e.key === 'Tab' && names.length === 1))) pick(names[at]);
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOffers(false); }
              }}
            />
            {names.length > 0 && (
              <span className="rep-offers" role="listbox" aria-label={box.name}>
                {names.map((n, i) => <button key={n} type="button" role="option" tabIndex={-1} aria-selected={i === at} className={cx(i === at && 'is-on')} onMouseDown={(e) => { e.preventDefault(); pick(n); }}>{n}</button>)}
              </span>
            )}
          </span>
        )}
      {error && <em id={`${id}-e`} role="alert">{error}</em>}
    </div>
  );
}
const Labeled = ({ name, full, error, children }: { name: string; full?: boolean; error?: string | null; children: ReactNode }) => (
  <div className={cx('rep-field', full && 'is-full', error && 'is-wrong')}><span className="rep-field__name">{name}</span>{children}{error && <em role="alert">{error}</em>}</div>
);
/** Two or three choices side by side; more than fit stand in a box that opens. */
export function Choose<T extends string>({ name, options, value, onChange, full, list, error }: { name: string; options: readonly { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; full?: boolean; list?: boolean; error?: string | null }) {
  if (list ?? options.length > 3) {
    return (
      <Labeled name={name} full={full} error={error}>
        <span className="rep-box rep-box--choice"><select aria-label={name} value={value ?? ''} onChange={(e) => onChange(e.target.value as T)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select><ChevronDown size={14} strokeWidth={2} aria-hidden /></span>
      </Labeled>
    );
  }
  return <Labeled name={name} full={full} error={error}><Segments name={name} options={options} value={value} onChange={onChange} /></Labeled>;
}
export function Segments<T extends string>({ name, options, value, onChange }: { name: string; options: readonly { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  // Changed by something else while the ring is on it: the ring goes with the choice.
  const group = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const has = document.activeElement;
    if (group.current?.contains(has) && has?.getAttribute('aria-checked') !== 'true') group.current.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [value]);
  return (
    <span className="rep-segments" role="radiogroup" aria-label={name} ref={group}>
      {options.map((o, i) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value || (value === null && i === 0) ? 0 : -1} onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!by) return;
            e.preventDefault();
            const next = (i + by + options.length) % options.length;
            onChange(options[next].value);
            (e.currentTarget.parentElement!.children[next] as HTMLElement).focus();
          }}
        >{o.label}</button>
      ))}
    </span>
  );
}
export const Tick = ({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) => (
  <button type="button" role="checkbox" aria-checked={on} className="rep-tick" onClick={() => onChange(!on)}><i aria-hidden>{on && <Check size={13} strokeWidth={3} />}</i>{children}</button>
);
/** A date, picked from the month. */
export function DateBox({ name, value, onChange, full }: { name: string; value: string | null; onChange: (id: string) => void; full?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Labeled name={name} full={full}>
      <span className="rep-date-box">
        <button type="button" className="rep-box" aria-label={name} aria-expanded={open} onClick={() => setOpen(!open)}><span>{value ? dayName(value) : '–'}</span><ChevronDown size={14} strokeWidth={2} aria-hidden /></button>
        {open && <Month value={value ?? TODAY} onPick={(id) => { onChange(id); setOpen(false); }} onClose={() => setOpen(false)} />}
      </span>
    </Labeled>
  );
}
/** A month to pick a day from. A day with something saved to it stands in bold. */
export function Month({ value, onPick, onClose }: { value: string; onPick: (id: string) => void; onClose: () => void }) {
  const r = useReport();
  const [month, setMonth] = useState(value.slice(0, 7));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: globalThis.MouseEvent) => { if (!box.current?.parentElement?.contains(e.target as Node)) onClose(); };
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', escape, true); };
  }, []); // eslint-disable-line
  const first = new Date(`${month}-01T12:00:00`), count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const move = (by: number) => { const d = new Date(first.getFullYear(), first.getMonth() + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const short = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short' });
  return (
    <div className="rep-month" ref={box} role="dialog" aria-label="Pick a Day">
      <div className="rep-month__head">
        <Key onClick={() => setMonth(move(-1))}>{short(move(-1))}</Key>
        <strong>{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
        <Key disabled={month >= TODAY.slice(0, 7)} onClick={() => setMonth(move(1))}>{short(move(1))}</Key>
      </div>
      <div className="rep-month__days">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x, i) => <small key={i} aria-hidden>{x}</small>)}
        {Array.from({ length: first.getDay() }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const id = `${month}-${String(i + 1).padStart(2, '0')}`;
          return <button key={id} type="button" aria-label={dayName(id)} aria-current={id === value ? 'date' : undefined} className={cx(id === value && 'is-on', r.dayOf(id).changes.length > 0 && 'has-report')} disabled={id > TODAY} onClick={() => onPick(id)}>{i + 1}</button>;
        })}
      </div>
    </div>
  );
}

export interface Question { words: string; /** One box beside the words: why. */ box?: { value: string; onChange: (v: string) => void; onEnter: () => void; error?: string | null }; keys: { label: string; act: () => void; blue?: boolean; danger?: boolean }[] }
/** The foot of every form: Delete far left, Cancel, Save. A question stands in place of the keys, never over the page. */
export function Foot({ onSave, onCancel, saveWord, start, beside, question }: { onSave: () => void; onCancel: () => void; saveWord: string; start?: ReactNode; beside?: ReactNode; question?: Question | null }) {
  const r = useReport();
  const asked: Question | null = r.asking
    ? { words: 'Not saved', keys: [{ label: 'Discard', act: () => r.answer('discard') }, { label: 'Keep Editing', act: () => r.answer('keep') }, { label: saveWord, act: () => r.answer('save'), blue: true }] }
    : question ?? null;
  // The words stand over the keys, in room the foot always keeps, so no key moves when it asks.
  if (asked) {
    return (
      <div className="rep-foot" role="alertdialog" aria-label={asked.words}>
        <strong className="rep-foot__asks">{asked.words}</strong>
        {asked.box && <div className="rep-foot__box" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); asked.box!.onEnter(); } }}><Field autoFocus box={{ name: asked.words, kind: 'text' }} value={asked.box.value} error={asked.box.error} onChange={asked.box.onChange} /></div>}
        {asked.keys.map((k) => <Key key={k.label} on="foot" blue={k.blue} wide={k.blue} danger={k.danger} onClick={k.act}>{k.label}</Key>)}
      </div>
    );
  }
  return (
    <div className="rep-foot">
      {start}
      <span className="rep-foot__beside">{beside}</span>
      <Key on="foot" onClick={onCancel}>Cancel</Key>
      <Key on="foot" blue wide onClick={onSave}>{saveWord}</Key>
    </div>
  );
}
/** The frame every form stands in, where the open item stood. Return goes to the next box and saves from the last; Escape cancels. */
export interface FormProps {
  title: string;
  /** What it is worth and what it is, when the boxes do not say. */
  amount?: string;
  about?: string;
  onSave: () => boolean;
  onCancel?: () => void;
  dirty: boolean;
  /** False when saving leaves a finished day finished. */
  reopens?: boolean;
  /** The days it saves to, when that is not only the one on screen. */
  finished?: boolean;
  word?: string;
  start?: ReactNode;
  beside?: ReactNode;
  question?: Question | null;
  onKeep?: () => void;
  wide?: boolean;
  /** The foot stays in sight while the rest scrolls. */
  stuck?: boolean;
  children: ReactNode;
}
export function Form({ title, amount, about, onSave: tries, onCancel, dirty, reopens = true, finished, word = 'Save', start, beside, question, onKeep, wide, stuck, children }: FormProps) {
  const r = useReport();
  const cancel = onCancel ?? (() => r.endEdit());
  const form = useRef<HTMLFormElement>(null);
  /** A save that found something wrong puts the cursor in the first red box, with what is in it selected. */
  const onSave = () => {
    const done = tries();
    if (!done) window.setTimeout(() => {
      const box = form.current?.querySelector<HTMLInputElement>('.is-wrong input, .is-wrong textarea, .is-wrong select, .is-wrong button') ?? (form.current?.querySelector('.rep-why') ? form.current.querySelector<HTMLInputElement>('.rep-bill input') : null);
      box?.focus();
      if (box && 'select' in box) box.select();
    }, 0);
    return done;
  };
  useEditor(dirty, onSave);
  return (
    <form
      ref={form}
      className={cx('rep-form', wide && 'is-wide', stuck && 'is-stuck')} aria-label={title} noValidate
      onSubmit={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (r.asking) r.answer('keep'); else if (question && onKeep) onKeep(); else cancel(); }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); onSave(); return; }
        // Up and Down walk a column of figures.
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.target as HTMLElement).closest('.is-side')) {
          const column = [...e.currentTarget.querySelectorAll<HTMLInputElement>('.is-side input')], to = column[column.indexOf(e.target as HTMLInputElement) + (e.key === 'ArrowDown' ? 1 : -1)];
          e.preventDefault();
          if (to) { to.focus(); to.select(); }
          return;
        }
        if (e.key !== 'Enter' || (e.target as HTMLElement).tagName !== 'INPUT') return;
        e.preventDefault();
        const boxes = [...e.currentTarget.querySelectorAll<HTMLInputElement>('input, textarea')];
        const next = boxes[boxes.indexOf(e.target as HTMLInputElement) + 1];
        if (next) { next.focus(); next.select(); } else onSave();
      }}
    >
      <BackKey />
      <header className="rep-open__head">
        <h3 className="rep-open__title"><Fit>{title}</Fit></h3>
        {amount !== undefined && <span className="rep-open__amount">{amount}</span>}
      </header>
      {about && <div className="rep-form__about">{about}</div>}
      {children}
      <Foot saveWord={reopens && (finished ?? r.day.isFinished) ? `Reopen and ${word}` : word} onSave={onSave} onCancel={cancel} start={start} beside={beside} question={question} />
    </form>
  );
}
/** What a figure or an account comes to, under the boxes. */
export const Under = ({ rows }: { rows: [string, string][] }) => <div className="rep-under">{rows.map(([name, value]) => <div key={name} className="rep-close"><span>{name}</span><span>{value}</span></div>)}</div>;
/** The one editing pattern for a figure: its box or boxes, one Store Close line, Cancel and Save. */
export function BoxForm({ title, boxes, storeClose, reopens, onSave }: { title: string; boxes: Box[]; storeClose?: string | null; reopens?: boolean; onSave: (v: Record<string, string>) => void }) {
  const first = useRef(Object.fromEntries(boxes.map((b) => [b.key, b.value])));
  const [v, setV] = useState(first.current);
  const [tried, setTried] = useState(false);
  const errors = Object.fromEntries(boxes.map((b) => [b.key, wrong(b, v[b.key], v)]));
  const r = useReport();
  const dirty = boxes.some((b) => v[b.key] !== first.current[b.key]);
  const save = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return false;
    // Saved as it was: nothing to write down, and a finished day stays finished.
    if (dirty) onSave(v); else r.endEdit();
    return true;
  };
  return (
    <Form title={title} dirty={dirty} onSave={save} reopens={reopens}>
      <div className="rep-boxes">
        {boxes.map((b, i) => <Field key={b.key} box={b} value={v[b.key]} autoFocus={i === 0} error={tried ? errors[b.key] : null} onChange={(x) => setV({ ...v, [b.key]: x })} />)}
      </div>
      {storeClose && <Under rows={[['Store Close', storeClose]]} />}
    </Form>
  );
}
export const typed = (n: number | null) => (n === null ? '' : n < 0 ? `-${money(-n)}` : money(n));
