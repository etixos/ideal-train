import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { cx } from '../../ui';
import { Fit, Key, PlusKey, Tag } from './parts';
import { dayLines, opensRow, type Agree, type Row, type Section } from './lines';
import { EXPENSE_KINDS, left, missing, type Day } from './model';
import { keyOf, openerOf, resolve, useReport, type Ghost } from './state';

/**
 * The Day tab. At rest the day's list stands in two columns; with a line open the same list stands in one, at the left, and
 * the open line takes the right. The line that was pressed keeps the height it had under the mouse.
 */
const OUTS = ['fig:payouts', 'out:vendor', 'out:expense', 'out:payroll', 'out:loan', 'out:atm', 'out:other', 'fig:driveOff'], ADJUSTS = ['fig:certificates', 'fig:loyalty', 'fig:rounding', 'fig:settlement'];
/** Where a new line goes among a section's rows: after the last one that comes before it once it is saved. */
function placeOf(d: Day, s: Section, near = ''): number {
  const total = s.rows.findIndex((x) => x.ref === `total:${s.id}`), end = total < 0 ? s.rows.length : total;
  if (s.id === 'expenses') {
    const rank = (ref: string) => { const p = d.payments.find((x) => ref === `pay:${x.id}`); return p ? EXPENSE_KINDS.indexOf(p.kind) : -1; };
    const mine = s.rows.map((x) => rank(x.ref)), after = mine.map((n) => n >= 0 && n <= EXPENSE_KINDS.indexOf(near as 'vendor')).lastIndexOf(true);
    return after < 0 ? 0 : after + 1;
  }
  if (s.id === 'deposit') { const at = s.rows.findIndex((x) => x.ref === near); return at < 0 ? end : at + 1; }
  if (s.id !== 'revenue') return end;
  const order = ADJUSTS.includes(near) ? ADJUSTS : OUTS, whole = s.rows.findIndex((x) => x.ref === (order === OUTS ? 'total:paidOut' : 'total:adjustments'));
  const ranks = s.rows.map((x) => order.indexOf(x.ref)), before = ranks.map((n) => n >= 0 && n <= order.indexOf(near)).lastIndexOf(true), next = ranks.findIndex((n) => n >= 0);
  return before >= 0 ? before + 1 : next >= 0 ? next : whole >= 0 ? whole + 1 : end;
}
/** A new line stands where it will land from the moment its boxes open. Its amount, and the Total, wait for Save. */
function withNew(d: Day, sections: Section[], ref: string, ghost: Ghost | null): Section[] {
  const g: Ghost = ghost ?? { section: { revenue: 'revenue', expenses: 'expenses', payments: 'payments', deposit: 'deposit', note: 'notes' }[keyOf(ref)]!, name: 'New' };
  return sections.map((s) => {
    if (s.id !== g.section) return s;
    const put = placeOf(d, s, g.near);
    return { ...s, add: undefined, agree: undefined, rows: [...s.rows.slice(0, put), { ref, kind: 'line', name: g.name, value: s.id === 'notes' ? undefined : '–', tag: g.tag }, ...s.rows.slice(put)] };
  });
}
const ADD_NAMES = { revenue: 'Add Payout', expenses: 'Add Expense', payments: 'Add Account Payment', deposit: 'Add Check', note: "Add Day's Note" } as const;

function Line({ row: r, on, narrow, onPress }: { row: Row; on: boolean; narrow?: boolean; onPress?: () => void }) {
  if (r.kind === 'group') return <h4 className={cx('rep-group', r.top && 'is-top')}>{r.name}</h4>;
  if (r.kind === 'heads') return <div className="rep-line rep-heads" aria-hidden><span className="rep-line__name" /><span className="rep-gallons">Gallons</span><span className="rep-line__sales">Sales</span></div>;
  const under = narrow && !!(r.check || (r.words && r.tag && !r.struck));
  const more = <>{r.check && <span className="rep-mono rep-line__check">CHK {r.check}</span>}{r.words && <span className="rep-quiet">{r.words}</span>}</>;
  const inside = (
    <>
      <span className="rep-line__name">
        <span className="rep-line__first"><Fit>{r.name}</Fit>{r.sort && !narrow && <Tag>{r.sort}</Tag>}{!under && more}</span>
        {under && <span className="rep-line__second">{more}</span>}
      </span>
      {r.tag && <span className="rep-line__tag"><Tag>{r.tag}</Tag></span>}
      {r.gallons !== undefined && <span className="rep-gallons">{r.gallons}</span>}
      {r.value !== undefined && <span className={cx(r.gallons !== undefined ? 'rep-line__sales' : r.tag ? 'rep-line__amount' : 'rep-line__value', r.red && 'is-red')}>{r.value}</span>}
    </>
  );
  const look = cx('rep-line', `rep-line--${r.kind}`, r.top && 'is-top', on && 'is-on', r.strong && 'is-strong', r.struck && 'is-struck', under && 'is-two');
  return onPress ? <button type="button" className={look} data-ref={r.ref} aria-pressed={on} onClick={onPress}>{inside}</button> : <div className={look} data-ref={r.ref}>{inside}</div>;
}

function Part({ s, picked, narrow, press }: { s: Section; picked?: string; narrow?: boolean; press: (ref: string, el: HTMLElement | null) => void }) {
  const r = useReport();
  const add = s.add && r.jobs.add[s.add];
  const openSection = picked === 'total:expenses' ? 'expenses' : picked === 'total:deposit' || picked?.startsWith('dep:') ? 'deposit' : undefined;
  const agree = !r.viewOnly && !r.day.isFinished && s.agree && openSection !== s.id ? s.agree : undefined;
  return (
    <section className="rep-section" aria-label={s.name}>
      <header className="rep-section__head"><h3>{s.name}</h3>{add && !r.viewOnly && <PlusKey label={ADD_NAMES[s.add!]} onClick={() => press(add, null)} />}</header>
      {s.start && (
        <div className="rep-start">
          <span>No Store Close</span>
          {!r.viewOnly && <span className="rep-start__keys"><Key onClick={() => press(r.jobs.import, null)}>Import Store Close</Key>{missing(r.day).length > 0 && <Key onClick={() => press('numbers:missing', null)}>Enter Numbers</Key>}</span>}
        </div>
      )}
      {s.rows.map((row) => (
        <Line key={row.ref} row={row} narrow={narrow} on={picked === row.ref} onPress={opensRow(row) && !row.ref.startsWith('new:') && openerOf(r.openers, r.day, row.ref) ? () => press(row.ref, null) : undefined} />
      ))}
      {agree && <div className="rep-agree"><Key onClick={() => r.agree(agree.what as Agree)}>{agree.label}</Key></div>}
    </section>
  );
}

export function DayPage() {
  const r = useReport();
  const picked = r.path[0];
  const isOpen = !!picked;
  const page = useRef<HTMLDivElement>(null);
  const kept = useRef<{ left: number; right: number; y: number | null; ref: string; at: number; folded: boolean }>({ left: 0, right: 0, y: null, ref: '', at: -1000, folded: false });
  const order = useRef<string[] | undefined>(undefined);
  if (!isOpen) order.current = undefined;
  else order.current ??= [...r.day.departments].sort((a, b) => b.sales - a.sales).map((x) => x.name);
  const dayAt = useRef(r.day.id);
  if (dayAt.current !== r.day.id) { dayAt.current = r.day.id; order.current = isOpen ? [...r.day.departments].sort((a, b) => b.sales - a.sales).map((x) => x.name) : undefined; }
  const adding = picked?.startsWith('new:');
  const sections = adding ? withNew(r.day, dayLines(r.day, order.current), picked, r.ghost) : dayLines(r.day, order.current);
  const [menu, setMenu] = useState<{ ref: string; x: number; y: number } | null>(null);

  const press = (ref: string, boxes?: boolean) => {
    kept.current.at = performance.now();
    if (!isOpen && page.current) {
      const row = page.current.querySelector<HTMLElement>(`[data-ref="${CSS.escape(ref)}"]`), scroller = row?.closest<HTMLElement>('[data-scroll]');
      kept.current = { ...kept.current, ref, y: row && scroller ? row.offsetTop - scroller.scrollTop : null };
    }
    r.open(ref, boxes);
  };

  // Another day starts at its top.
  const shownDay = useRef(r.day.id);
  if (shownDay.current !== r.day.id) { shownDay.current = r.day.id; kept.current = { ...kept.current, left: 0, right: 0 }; }
  /** Scrolls only as far as it takes to see the whole line, both of its lines. */
  const seen = (list: HTMLElement, row: HTMLElement) => {
    if (row.offsetTop < list.scrollTop + 8) list.scrollTop = row.offsetTop - 32;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight - 8) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight + 32;
  };

  // The fold and the unfold: set the list where the pressed line was, or the columns where they were left.
  useLayoutEffect(() => {
    const el = page.current;
    if (!el) return;
    if (!isOpen) {
      el.querySelector('[data-scroll="left"]')!.scrollTop = kept.current.left;
      el.querySelector('[data-scroll="right"]')!.scrollTop = kept.current.right;
      return;
    }
    const list = el.querySelector<HTMLElement>('[data-scroll="list"]');
    // The line he pressed keeps its height, even where another line of its group is the one picked.
    const find = (ref: string) => list?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(ref)}"]`);
    const row = (kept.current.y !== null && find(kept.current.ref)) || find(picked);
    if (!list || !row) return;
    const y = kept.current.y ?? Math.round(list.clientHeight / 3), want = Math.max(0, row.offsetTop - y);
    const inner = list.firstElementChild as HTMLElement;
    inner.style.paddingBottom = '';
    const short = want + list.clientHeight - list.scrollHeight;
    if (short > 0) inner.style.paddingBottom = `${24 + short}px`;
    list.scrollTop = want;
    seen(list, find(picked) ?? row);
    kept.current.folded = kept.current.y !== null;
    kept.current.y = null;
  }, [isOpen, r.todo === null, !isOpen && r.day.id]); // eslint-disable-line
  // Another line picked by key, by a figure at the top or from Left to Do: bring it into view, and no further.
  useLayoutEffect(() => {
    const list = page.current?.querySelector<HTMLElement>('[data-scroll="list"]');
    const row = list?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(picked ?? '')}"]`);
    if (!list || !row) return;
    // Just folded: the line stays exactly where it was pressed.
    if (kept.current.folded) kept.current.folded = false;
    else seen(list, row);
  }, [picked, adding && `${r.ghost?.section} ${r.ghost?.near}`]); // eslint-disable-line
  // The key he pressed is gone with what it closed: the line takes the keyboard, so the arrows, Return and Escape go on working.
  const last = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const ref = picked ?? last.current;
    last.current = picked;
    const has = document.activeElement as HTMLElement | null;
    if (!ref || r.form || (has && has !== document.body && !(has.dataset.ref && page.current?.contains(has)))) return;
    page.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(ref)}"]`)?.focus({ preventScroll: true });
  }, [picked, r.path.length, r.form]); // eslint-disable-line

  /** Two quick presses go straight to the boxes, wherever the second one lands after the page has folded. */
  const twice = (e: MouseEvent) => {
    if (e.detail < 2 || performance.now() - kept.current.at > 450) return;
    e.preventDefault();
    e.stopPropagation();
    r.edit();
  };

  /** Right-click: the same keys the open line has, a press sooner. */
  const rightClick = (e: MouseEvent) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('button[data-ref]'), sheet = page.current;
    if (!row || !sheet || adding) return;
    e.preventDefault();
    const box = sheet.getBoundingClientRect(), scale = box.width / sheet.offsetWidth;
    setMenu({ ref: row.dataset.ref!, x: Math.min((e.clientX - box.left) / scale, sheet.offsetWidth - 176), y: Math.min((e.clientY - box.top) / scale, sheet.offsetHeight - 124) });
  };
  const shortcuts = menu && <LineMenu at={menu} onClose={() => setMenu(null)} press={press} />;

  if (!isOpen && !r.todo) {
    return (
      <div className="rep-sheet rep-sheet--rest" ref={page} onContextMenu={rightClick}>
        {shortcuts}
        {(['left', 'right'] as const).map((side) => (
          <div key={side} className={`rep-half rep-half--${side}`} data-scroll={side} onScroll={(e) => { kept.current[side] = e.currentTarget.scrollTop; }}>
            <div className="rep-half__in">{sections.filter((s) => s.side === side).map((s) => <Part key={s.id} s={s} press={(ref) => press(ref)} />)}</div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="rep-sheet rep-sheet--open" ref={page} onClickCapture={twice} onContextMenu={rightClick}>
      {shortcuts}
      <div className="rep-list" data-scroll="list">
        <div className="rep-list__in">
          {r.todo ? <TodoList press={(ref) => { kept.current.at = performance.now(); r.open(ref); }} /> : sections.map((s) => <Part key={s.id} s={s} narrow picked={picked} press={(ref) => { kept.current.at = performance.now(); if (ref === picked && ref !== 'numbers:missing' && r.path.length === 1 && !r.form) return; r.open(ref); }} />)}
        </div>
      </div>
      <OpenItem />
    </div>
  );
}

function LineMenu({ at, onClose, press }: { at: { ref: string; x: number; y: number }; onClose: () => void; press: (ref: string, boxes?: boolean) => void }) {
  const r = useReport(), box = useRef<HTMLDivElement>(null), ref = resolve(r.day, at.ref), p = ref.startsWith('pay:') ? r.day.payments.find((x) => x.id === keyOf(ref)) : undefined;
  useEffect(() => {
    box.current?.querySelector('button')?.focus();
    const away = (e: globalThis.MouseEvent) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', escape, true); };
  }, []); // eslint-disable-line
  const item = (name: string, act: () => void) => <button key={name} type="button" role="menuitem" onClick={() => { onClose(); act(); }}>{name}</button>;
  const waits = !r.viewOnly && !r.day.isFinished && p && !p.error && p.from === 'register' && (p.by === 'Check' || !['account', 'repayment', 'cashIn'].includes(p.kind));
  return (
    <div className="rep-menu" role="menu" ref={box} style={{ left: at.x, top: at.y }}>
      {item('Open', () => press(at.ref))}
      {r.canEdit(at.ref) && item('Edit', () => press(at.ref, true))}
      {waits && item(p.confirmed ? 'Undo Confirm' : 'Confirm', () => r.confirm([p.id], !p.confirmed))}
    </div>
  );
}

/** Whatever is open, in the one place things open. */
export function OpenItem() {
  const r = useReport(), top = r.path[r.path.length - 1];
  if (!top) return <div className="rep-item" />;
  const at = resolve(r.day, top), opener = r.openers[at.split(':')[0]];
  if (!opener) return <div className="rep-item" />;
  const Body = r.form && opener.Form && !opener.fixed?.(r.day, keyOf(at)) ? opener.Form : opener.View;
  return <div className="rep-item" key={`${r.day.id} ${r.path.join(' > ')} ${r.form}`}><Body id={at} /></div>;
}

/** What is left, in place of the day's list. A finished job keeps its place. */
function TodoList({ press }: { press: (ref: string) => void }) {
  const r = useReport(), open = left(r.day);
  // A finished job shows its own figure, the same one its line has on the day.
  const rows = dayLines(r.day).flatMap((s) => s.rows), figure = (opens: string) => rows.find((x) => x.ref === (opens === 'dep:cash' ? 'total:deposit' : opens))?.value ?? 'Done';
  const lines = (r.todo ?? []).map((t) => ({ t, now: open.find((o) => o.id === t.id) }));
  const part = (name: string, holds: boolean) => {
    const mine = lines.filter((x) => x.t.holds === holds);
    if (!mine.length) return null;
    return (
      <>
        <h4 className="rep-group is-top">{name}</h4>
        {mine.map(({ t, now }) => <Line key={t.id} row={{ ref: t.opens, kind: 'line', name: t.name, value: now ? now.words : figure(t.opens) }} on={r.path[0] === t.opens} onPress={openerOf(r.openers, r.day, t.opens) ? () => press(t.opens) : undefined} />)}
      </>
    );
  };
  return <section className="rep-section rep-todo" aria-label="Left to Do"><header className="rep-section__head"><h3>Left to Do</h3></header>{part('Before Finish', true)}{part('Can Wait', false)}</section>;
}
