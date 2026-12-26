import { BookOpen, Calendar, ChevronLeft, ChevronRight, ClipboardList, Clock, Fuel, ListFilter, Lock, Receipt, Search, Share, Truck, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { cx } from '../ui';
import { useScope } from '../theme/ThemeScope';
import { DayPage } from './reports/DayPage';
import { dayLines, opensRow, type AddTo } from './reports/lines';
import { TODAY, dayName, dollars, hasTally, left, money, shiftDay, shortWord, sums, type Day } from './reports/model';
import { OPENERS } from './reports/money';
import { Choose, Key, Month } from './reports/parts';
import { FILTERS, REGISTER_OPENERS, RegisterPage, filtersOn } from './reports/RegisterPage';
import { NO_FILTER, ReportProvider, openerOf, resolve, useReport, type Jobs } from './reports/state';

/**
 * Reports' Daily Report in its Mac window, redesigned (Dec 26 2026). Made-up days only.
 * The window is drawn at the app's own sizes; Platforms.tsx picks how wide it is and who is signed in.
 */
export const REPORT_WINDOWS = [
  { value: '1288', label: 'Window 1288 × 944' },
  { value: '1040', label: 'Window 1040 × 944' },
  { value: '1720', label: 'Window 1720 × 944' },
];
const openers = { ...OPENERS, ...REGISTER_OPENERS };
/** The keys that start a job, and what each opens. `add` holds each section's plus. */
const jobs: Jobs = { count: 'dep:cash', share: 'page:report', import: 'import:close', add: { revenue: 'new:revenue', expenses: 'new:expenses', payments: 'new:payments', deposit: 'new:deposit', note: 'new:note' } };

export function ReportsMacSim({ width = 1288, viewOnly = false, failNext, onFailed }: { width?: number; viewOnly?: boolean; failNext?: boolean; onFailed?: () => void }) {
  return (
    <ReportProvider openers={openers} jobs={jobs} viewOnly={viewOnly} failNext={failNext} onFailed={onFailed}>
      <Window width={width} />
    </ReportProvider>
  );
}

/** The section he is in, for Command-N. At rest, or where nothing can be added, it is Expenses. */
function sectionOf(ref: string | undefined, d: Day): AddTo {
  const at = ref && dayLines(d).find((s) => s.add && s.rows.some((x) => x.ref === ref || resolve(d, x.ref) === ref));
  return (at && at.add) || 'expenses';
}
const PAGES = [['Today', Calendar], ['Daily Reports', ClipboardList], ['Expenses', Receipt], ['Payroll', Clock], ['Accounts', Users], ['Fuel', Fuel], ['Journal', BookOpen]] as const;

function Window({ width }: { width: number }) {
  const r = useReport();
  const { opts } = useScope();
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const rail = width < 1240;

  const keys = (e: KeyboardEvent) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName), command = e.metaKey || e.ctrlKey;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (command && e.key === 'f') { stop(); search.current?.focus(); return; }
    if (command && e.key === '[') { stop(); r.goTo(shiftDay(r.day.id, -1)); return; }
    if (command && e.key === ']') { stop(); r.goTo(shiftDay(r.day.id, 1)); return; }
    if (command && (e.key === '1' || e.key === '2')) { stop(); r.setTab(e.key === '1' ? 'day' : 'register'); return; }
    if (command && (e.key === 'e' || e.key === 'p')) { stop(); r.openOnDay(r.jobs.share); if (e.key === 'p') window.setTimeout(() => window.print(), 150); return; }
    if (command && !r.viewOnly && e.key === 'o') { stop(); r.openOnDay(r.jobs.import); return; }
    if (command && !r.viewOnly && e.key === 'n') { stop(); r.openOnDay(r.jobs.add[sectionOf(r.path[0], r.day)] ?? r.jobs.add.expenses); return; }
    if (typing || command) { if (command && e.key === 'z' && !typing) { stop(); r.undoConfirm(); } return; }
    if (e.key === 'Escape') { if (r.path.length > 1) r.back(); else if (r.path.length || r.todo) r.close(); return; }
    if (r.tab !== 'day') return;
    if (e.key === 'Enter' && r.path.length && (e.target as HTMLElement).dataset.ref === r.path[0]) { stop(); r.edit(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    stop();
    const lines = r.todo ? r.todo.map((t) => t.opens) : dayLines(r.day).flatMap((s) => s.rows).filter(opensRow).map((x) => x.ref);
    const mine = lines.filter((ref) => openerOf(r.openers, r.day, ref)), by = e.key === 'ArrowDown' ? 1 : -1;
    const shown = [...(root.current?.querySelectorAll<HTMLElement>('button[data-ref]') ?? [])].map((x) => x.dataset.ref!).filter((x) => mine.includes(x));
    const list = shown.length ? shown : mine;
    const at = list.indexOf(r.path[0] ?? (document.activeElement as HTMLElement | null)?.dataset?.ref ?? '');
    const next = list[at < 0 ? (by > 0 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, at + by))];
    // With a line open, the open item follows. At rest, only the ring moves.
    if (r.path.length) r.open(next, false); else root.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(next)}"]`)?.focus();
  };

  /** A second press right after a Confirm or an Undo lands on whatever took its place. It does nothing. */
  const pressed = useRef({ x: 0, y: 0, at: 0 });
  const again = (e: MouseEvent) => {
    if (!e.detail) return;
    const was = pressed.current, now = performance.now();
    // Only the press that did it is guarded, on its own spot.
    if (Math.abs(e.clientX - was.x) < 24 && Math.abs(e.clientY - was.y) < 24 && r.agreedAt.current >= was.at && now - r.agreedAt.current < 500) { e.preventDefault(); e.stopPropagation(); return; }
    pressed.current = { x: e.clientX, y: e.clientY, at: now };
  };

  // Whatever had the keyboard can close with what it was in. The window keeps it, so the next key still works.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current && document.activeElement === document.body) root.current?.focus({ preventScroll: true });
    begun.current = true;
  }, [r.path, r.tab, r.form, r.day.id]);

  return (
    <div className={cx('rep', opts.appearance === 'dark' && 'rep--dark')} style={{ width }} ref={root} tabIndex={-1} onKeyDown={keys} onClickCapture={again} role="application" aria-label="Reports, Daily Report"
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!r.viewOnly) r.openOnDay(r.jobs.import); }}>
      <div className="rep-mast">
        <span className="rep-lights" aria-hidden><i /><i /><i /></span>
        <strong>DIAMOND STOP</strong>
        {r.viewOnly && <span className="rep-mast__note">View Only</span>}
      </div>
      <div className="rep-body">
        <nav className={cx('rep-side', rail && 'is-rail')} aria-label="Pages">
          {PAGES.map(([name, Icon]) => (
            <span key={name} className={cx('rep-side__page', name === 'Daily Reports' && 'is-on')} aria-current={name === 'Daily Reports' ? 'page' : undefined} title={rail ? name : undefined}>
              <Icon size={20} strokeWidth={1.5} aria-hidden />{!rail && name}
            </span>
          ))}
        </nav>
        <main className="rep-page">
          <DayRow />
          <Summary />
          <div className="rep-tabs">
            <div role="tablist" aria-label="Daily Report">
              {(['day', 'register'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={r.tab === t} className="rep-tab" onClick={() => r.setTab(t)}>{t === 'day' ? 'Day' : 'Register'}</button>)}
            </div>
            {r.tab === 'register' && <FilterKey />}
            <label className="rep-search">
              <Search size={15} strokeWidth={2} aria-hidden />
              <input ref={search} type="text" placeholder="Search Tickets" aria-label="Search Tickets" value={r.query} onChange={(e) => r.setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); r.setQuery(''); } }} />
              {r.query && <button type="button" aria-label="Clear Search" onClick={() => r.setQuery('')}><X size={14} strokeWidth={2.25} aria-hidden /></button>}
            </label>
          </div>
          {r.unsaved && <div className="rep-unsaved" role="alert"><strong>Not Saved</strong><Key onClick={r.tryAgain}>Try Again</Key></div>}
          {r.tab === 'day' ? <DayPage /> : <RegisterPage />}
        </main>
      </div>
    </div>
  );
}

function DayRow() {
  const r = useReport(), d = r.day;
  const [calendar, setCalendar] = useState(false);
  const open = left(d), holding = open.filter((t) => t.holds).length;
  return (
    <div className="rep-dayrow">
      <div className="rep-arrows">
        <button type="button" aria-label="Day Before" title="Day Before" onClick={() => r.goTo(shiftDay(d.id, -1))}><ChevronLeft size={18} strokeWidth={2.25} aria-hidden /></button>
        <button type="button" aria-label="Day After" title="Day After" disabled={d.id >= TODAY} onClick={() => r.goTo(shiftDay(d.id, 1))}><ChevronRight size={18} strokeWidth={2.25} aria-hidden /></button>
      </div>
      <div className="rep-date">
        <button type="button" className="rep-date__key" aria-expanded={calendar} onClick={() => setCalendar(!calendar)}><h2>{dayName(d.id)}</h2></button>
        {calendar && <Month value={d.id} onPick={(id) => { setCalendar(false); r.goTo(id); }} onClose={() => setCalendar(false)} />}
      </div>
      <div className="rep-events">
        {d.events.delivery && <span className="rep-event"><Truck size={16} strokeWidth={1.5} aria-hidden />Fuel Delivery <b className="rep-mono">{money(d.events.delivery.reduce((n, [, x]) => n + x, 0), 0)}</b> <small>GAL</small></span>}
        {d.events.priceChange && <span className="rep-event"><Fuel size={16} strokeWidth={1.5} aria-hidden />Fuel Price Change</span>}
      </div>
      <div className="rep-dayrow__keys">
        <Key on="stone" label="Share" onClick={() => r.openOnDay(r.jobs.share)}><Share size={16} strokeWidth={1.75} aria-hidden /></Key>
        {!r.viewOnly && open.length > 0 && <Key on="stone" onClick={r.showTodo}>{holding ? `${holding} Left` : `${open.length} Can Wait`}</Key>}
        <TopKey />
      </div>
    </div>
  );
}
/** One key, one place: Count Deposit, then Finish, then Finished with its lock. It turns to stone while boxes are open. */
function TopKey() {
  const r = useReport(), d = r.day;
  if (d.isFinished) return <Key on="stone" wide onClick={() => r.openOnDay('history:finished')}><Lock size={13} strokeWidth={2.25} aria-hidden />Finished</Key>;
  if (r.viewOnly) return null;
  if (!d.count) return <Key on="stone" wide blue={!r.form} onClick={() => r.openOnDay(r.jobs.count, true)}>Count Deposit</Key>;
  return <Key on="stone" wide blue={!r.form} onClick={r.finish}>Finish</Key>;
}

function Summary() {
  const r = useReport(), s = sums(r.day);
  const figures = [
    { ref: 'total:merchandise', name: 'Merchandise', value: dollars(s.merchandise) }, { ref: 'total:sales', name: 'Total Sales', value: dollars(s.sales) },
    { ref: 'total:deposit', name: 'Deposit', value: !r.day.count && hasTally(r.day.countDraft) ? 'Count started' : dollars(s.deposit) }, { ref: 'total:short', name: shortWord(s.short), value: s.short === null ? '–' : dollars(Math.abs(s.short)), red: s.short !== null && s.short < 0 },
  ];
  return (
    <div className="rep-summary">
      {figures.map((f) => <button key={f.ref} type="button" onClick={() => r.openOnDay(f.ref)}><span>{f.name}</span><b className={cx(f.red && 'is-red')}>{f.value}</b></button>)}
    </div>
  );
}

/** One key, one menu: Sort first, every group starting with All, Clear Filters last. */
function FilterKey() {
  const r = useReport(), on = filtersOn(r.filter);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: globalThis.MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', escape, true); };
  }, [open]);
  return (
    <div className="rep-filter" ref={box}>
      <Key on="stone" onClick={() => setOpen(!open)}><ListFilter size={15} strokeWidth={2} aria-hidden />{on ? `Filter ${on}` : 'Filter'}</Key>
      {open && (
        <div className="rep-filter__menu" role="dialog" aria-label="Filter">
          {FILTERS.map(([k, name, options]) => <Choose key={k} list name={name} options={options.map((o) => ({ value: o, label: o }))} value={r.filter[k]} onChange={(v) => r.setFilter({ ...r.filter, [k]: v })} />)}
          <Key disabled={!on} onClick={() => r.setFilter(NO_FILTER)}>Clear Filters</Key>
        </div>
      )}
    </div>
  );
}
