import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { FIRST_DAY, SAMPLE_DAYS } from '../reportsDay';
import { EXPENSE_KINDS, TODAY, checksIn, emptyDay, expensesOf, left, now, reopensFor, sums, type Day, type Payment, type Todo } from './model';
import { ticketsOf } from './fixes';
import { dayLines, opensRow, type AddTo, type Agree } from './lines';

/**
 * The Daily Report's one place for what is open and what is saved. A page part asks for `useReport()`; nothing else holds state.
 *
 * What can be opened is a table (`Openers`), one entry for each kind of line. An entry with a `Form` has an Edit key; one
 * without has none. The same goes for the keys that start a job (`Jobs`): a job that is not in the table shows no key.
 */
export interface Opener {
  /** Its name over the open item, and on the way back to it. */
  title: (d: Day, key: string) => string;
  View: ComponentType<{ id: string }>;
  Form?: ComponentType<{ id: string }>;
  /** The boxes are not offered for this one (a line that only adds others up). */
  fixed?: (d: Day, key: string) => boolean;
  /** Nothing there yet: pressing it goes straight to its boxes. */
  empty?: (d: Day, key: string) => boolean;
  /** What its key says when the boxes are a count and not a figure: Recount. */
  word?: (d: Day, key: string) => string;
}
export type Openers = Record<string, Opener>;
/** What a key at the top of the page or a section starts. Each names the line it opens. */
export interface Jobs { count: string; share: string; import: string; add: Record<AddTo, string> }
export interface SaveHow {
  /** False when it leaves a finished day finished. */
  reopen?: boolean;
  dayId?: string;
  /** The boxes stay open: something beside them was saved. */
  stay?: boolean;
  /** What is open afterwards. */
  path?: string[];
  /** The answer is worth reading before the next job: Left to Do waits on it. */
  read?: (d: Day) => boolean;
}
/** The new line while its boxes are open: where it will land, and its name so far. Its amount shows once it is saved, with the new Total. */
export interface Ghost { section: string; name: string; tag?: string; /** The line it joins, when it adds to one. */ near?: string }
export interface Filter { sort: string; type: string; tender: string; rung: string; time: string; amount: string }
export const NO_FILTER: Filter = { sort: 'Latest', type: 'All', tender: 'All', rung: 'All', time: 'All', amount: 'All' };

export interface Editor { dirty: boolean; save: () => boolean }
export type Tab = 'day' | 'register';

interface Report {
  day: Day;
  tab: Tab;
  setTab: (t: Tab) => void;
  viewOnly: boolean;
  openers: Openers;
  jobs: Jobs;
  /** What is open, the line first, then what was pressed inside it. */
  path: string[];
  form: boolean;
  open: (ref: string, form?: boolean) => void;
  /** The same, from the frame: whatever tab he is on, it opens on Day. */
  openOnDay: (ref: string, form?: boolean) => void;
  /** `boxes`: straight to its boxes. Saved or cancelled, they give back what they were pressed in. */
  into: (ref: string, boxes?: boolean) => void;
  back: () => void;
  close: () => void;
  edit: () => void;
  /** Its boxes are his to open. */
  canEdit: (ref: string) => boolean;
  /** Puts the boxes away. A line that has nothing to show yet closes. */
  endEdit: (stay?: boolean) => void;
  goTo: (id: string, path?: string[]) => void;
  /** Saves a change to the day it was made on, and writes it down. False when it did not save: what was typed stays. */
  save: (what: string, change: (d: Day) => Day, how?: SaveHow) => boolean;
  /** A save did not go through, and what tries it again. */
  unsaved: boolean;
  tryAgain: () => void;
  /** When something was last confirmed or taken back, so a second press on that spot does nothing. */
  agreedAt: RefObject<number>;
  /** Keeps a count that is not finished. Nothing is written down for it. */
  keep: (change: (d: Day) => Day) => void;
  /** Every day with something saved to it. */
  days: Record<string, Day>;
  ghost: Ghost | null;
  setGhost: (g: Ghost | null) => void;
  filter: Filter;
  setFilter: (f: Filter) => void;
  dayOf: (id: string) => Day;
  agree: (what: Agree) => void;
  confirm: (ids: string[], yes: boolean, stay?: boolean) => void;
  undoConfirm: () => void;
  finish: () => void;
  reopen: () => void;
  /** The Left to Do list, as it stood when it was opened. */
  todo: Todo[] | null;
  showTodo: () => void;
  /** Something typed and not saved, and he pressed something else: the foot asks. */
  asking: boolean;
  answer: (how: 'discard' | 'keep' | 'save') => void;
  setEditor: (e: Editor | null) => void;
  guard: (act: () => void) => void;
  query: string;
  setQuery: (q: string) => void;
}
const Ctx = createContext<Report | null>(null);
export const useReport = (): Report => {
  const r = useContext(Ctx);
  if (!r) throw new Error('useReport outside the Daily Report');
  return r;
};
export const keyOf = (ref: string) => ref.slice(ref.indexOf(':') + 1);
const kindOf = (ref: string) => ref.split(':')[0];

/** Some lines open another line's item: Singles Tax is Tax, a payout with one payment is that payment, a missing number is Enter Numbers. */
export function resolve(d: Day, ref: string): string {
  const s = sums(d);
  const key = keyOf(ref);
  const cashFirst = !d.count ? 'dep:cash' : 'numbers:missing';
  if (ref === 'total:deposit') return 'dep:total';
  if (kindOf(ref) === 'pay') { const no = d.payments.find((p) => p.id === key)?.ticket; if (no) return `ticket:${no}`; }
  // A charge with one receipt is that ticket. One not assigned asks for its customer instead.
  if (kindOf(ref) === 'charge') {
    const c = d.chargeList.find((x) => x.id === key), mine = c && c.state !== 'unassigned' ? ticketsOf(d, c) : [];
    if (mine.length === 1) return `ticket:${mine[0].no}`;
  }
  if (ref === 'rev:sales') ref = 'total:sales';
  if (ref === 'fig:singles' || ref === 'total:tax' || ref === 'diff:tax') ref = 'fig:tax';
  if (ref === 'diff:merchandise' || ref === 'diff:sales') return 'details:day';
  const gone: Record<string, unknown> = { 'total:merchandise': s.merchandise, 'total:lottery': s.lottery, 'fig:tax': s.tax, 'total:fuel': s.fuel, 'total:sales': s.sales, 'total:paidOut': s.paidOut, 'total:adjustments': s.adjustments };
  if (gone[ref] === null) return 'numbers:missing';
  if (kindOf(ref) === 'fig' && d.figures[key as keyof Day['figures']]?.value === null) return 'numbers:missing';
  if ((ref === 'total:takenIn' && s.takenIn === null) || (ref === 'total:revenue' && s.revenue === null) || (ref === 'total:short' && s.short === null)) return cashFirst;
  if (kindOf(ref) === 'out') {
    const mine = d.payments.filter((p) => p.kind === key && !p.error && (p.by === 'Cash' || !EXPENSE_KINDS.includes(p.kind)));
    if (mine.length === 1) return resolve(d, `pay:${mine[0].id}`);
  }
  return ref;
}
/** The line that stands picked in the list. Tax and Singles Tax open their Total, so the picked line and the title say one amount. */
const lineOf = (d: Day, ref: string) => (d.singlesTax && ['fig:tax', 'fig:singles', 'diff:tax'].includes(ref) ? 'total:tax' : !d.singlesTax && ref === 'total:tax' ? 'fig:tax' : ref);
export const openerOf = (openers: Openers, d: Day, ref: string): Opener | undefined => openers[kindOf(resolve(d, ref))];

export function ReportProvider({ openers, jobs, viewOnly, failNext, onFailed, children }: { openers: Openers; jobs: Jobs; viewOnly: boolean; /** The next save does not go through, to see what the page does. */ failNext?: boolean; onFailed?: () => void; children: ReactNode }) {
  const [days, setDays] = useState<Record<string, Day>>(SAMPLE_DAYS);
  const [dayId, setDayId] = useState(FIRST_DAY);
  const [tab, setTabNow] = useState<Tab>('day');
  const [paths, setPaths] = useState<Record<Tab, string[]>>({ day: [], register: ['tickets:all'] });
  const [form, setForm] = useState(false);
  const [todo, setTodo] = useState<Todo[] | null>(null);
  const [ask, setAsk] = useState<(() => void) | null>(null);
  const [query, setQueryNow] = useState('');
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [filter, setFilter] = useState(NO_FILTER);
  const editor = useRef<Editor | null>(null);
  const confirmed = useRef<{ day: string; ids: string[] } | null>(null);
  const cameFrom = useRef<Tab>('day');
  const agreedAt = useRef(-1000);
  /** What was open before the boxes of an empty line took its place. Cancel goes back to it. */
  const before = useRef<string[]>([]);
  /** The line inside an open one whose boxes were opened without looking at it first. */
  const straight = useRef<string | null>(null);
  const held = useRef<{ calls: (() => void)[]; form: boolean; fresh: boolean }>({ calls: [], form: false, fresh: false });
  const [unsaved, setUnsaved] = useState(false);
  const saved = useRef(true);

  const dayOf = (id: string) => days[id] ?? emptyDay(id);
  const day = dayOf(dayId);
  const path = paths[tab];
  const setPath = (p: string[], on: Tab = tab) => setPaths((x) => ({ ...x, [on]: p }));
  const canForm = (d: Day, ref: string) => {
    const at = resolve(d, ref), o = openers[kindOf(at)];
    return !viewOnly && !!o?.Form && !o.fixed?.(d, keyOf(at));
  };
  const startsEmpty = (d: Day, ref: string) => {
    const at = resolve(d, ref);
    return canForm(d, ref) && !!openers[kindOf(at)]?.empty?.(d, keyOf(at));
  };

  const guard = (act: () => void) => {
    if (editor.current?.dirty) setAsk(() => act);
    else act();
  };
  /** `boxes` false is a line walked past with the arrows: it is only looked at, so an empty one does not take the keyboard. */
  const show = (pressed: string, boxes?: boolean, d = day, on: Tab = tab) => {
    const ref = lineOf(d, pressed), was = paths[on], drafting = form && was.length === 1 && startsEmpty(d, was[0]);
    if (!drafting) before.current = was;
    setPath([ref], on);
    setForm(canForm(d, ref) && (boxes ?? startsEmpty(d, ref)));
  };
  const goTo: Report['goTo'] = (id, straight) => guard(() => {
    if (id > TODAY && !days[id]) return;
    const next = dayOf(id), line = paths.day[0] && lineOf(next, paths.day[0]);
    before.current = [];
    setDayId(id);
    setTodo(null);
    if (straight) { setTabNow('day'); setPath(straight, 'day'); setForm(false); return; }
    // An open line stays open when the next day has it too. A payment belongs to its own day.
    const stays = line && !line.startsWith('pay:') && dayLines(next).some((s) => s.rows.some((r) => opensRow(r) && r.ref === line));
    setPath(stays ? [line] : [], 'day');
    setForm(!!stays && tab === 'day' && startsEmpty(next, line));
    setPath([paths.register[0]], 'register');
  });

  const save: Report['save'] = (what, change, how = {}) => {
    const { reopen = true, dayId: id = dayId, stay, path: then, read } = how;
    if (failNext) {
      // One press can save to two days. Both are held, and both go when he tries again.
      if (!held.current.fresh) {
        held.current = { calls: [], form, fresh: true };
        queueMicrotask(() => { held.current.fresh = false; onFailed?.(); });
      }
      held.current.calls.push(() => latest.current(what, change, { dayId: id, ...how }));
      saved.current = false;
      setUnsaved(true);
      return false;
    }
    saved.current = true;
    held.current = { calls: [], form: false, fresh: false };
    setUnsaved(false);
    const was = dayOf(id);
    let next = change(was);
    const line = { at: now(), what };
    next = { ...next, changes: [...next.changes, ...(was.isFinished && reopen && what !== 'Reopened' ? [{ at: line.at, what: 'Reopened' }] : []), line] };
    if (was.isFinished) {
      if (reopen) next = { ...next, isFinished: false };
      else next = { ...next, late: [...next.late, { ...line, before: sums(was).short, after: sums(next).short }] };
    }
    setDays((x) => ({ ...x, [id]: next }));
    // Saved: the boxes close and the line stays open, with its new figure.
    if (stay) return true;
    editor.current = null;
    setForm(false);
    if (then) setPath(then);
    else if (path.length > 1 && straight.current === path[path.length - 1]) setPath(path.slice(0, -1));
    straight.current = null;
    // From Left to Do, a job that is done hands over to the next one.
    if (todo && id === dayId && !read?.(next)) {
      const open = left(next), at = todo.findIndex((t) => t.opens === path[0]);
      if (at >= 0 && !open.some((t) => t.id === todo[at].id)) {
        const after = [...todo.slice(at + 1), ...todo.slice(0, at)].find((t) => open.some((o) => o.id === t.id) && openerOf(openers, next, t.opens));
        if (after) show(after.opens, undefined, next);
      }
    }
    return true;
  };
  const latest = useRef(save);
  latest.current = save;
  const keep: Report['keep'] = (change) => setDays((x) => ({ ...x, [dayId]: change(x[dayId] ?? emptyDay(dayId)) }));
  const confirm: Report['confirm'] = (ids, yes, stay) => {
    const names = day.payments.filter((p) => ids.includes(p.id));
    if (!names.length) return;
    agreedAt.current = performance.now();
    confirmed.current = yes ? { day: dayId, ids } : null;
    save(`${names.length === 1 ? names[0].name : `${names.length} payments`} ${yes ? 'confirmed' : 'not confirmed'}`, (d) => ({ ...d, payments: d.payments.map((p) => (ids.includes(p.id) ? { ...p, confirmed: yes } : p)) }), { reopen: names.some((p) => reopensFor(p.kind)), stay });
  };
  const waitingIds = (list: Payment[]) => list.filter((p) => !p.confirmed).map((p) => p.id);

  const value: Report = {
    day, tab, viewOnly, openers, jobs, path, form, todo, query, dayOf, save, keep, days, ghost, setGhost, filter, setFilter, confirm, goTo, guard, unsaved, agreedAt,
    tryAgain: () => { const go = () => { const { calls } = held.current; held.current = { calls: [], form: false, fresh: false }; setUnsaved(false); calls.forEach((f) => f()); }; if (held.current.form || !form) go(); else guard(go); },
    setTab: (t) => guard(() => {
      setForm(false);
      // Day pressed while on Day puts the two columns back.
      if (t === tab && t === 'day') { setPath([]); setTodo(null); }
      if (t === 'day' && query) { setQueryNow(''); setPath(['tickets:all'], 'register'); }
      setTabNow(t);
    }),
    open: (ref, boxes) => guard(() => { if (ref.startsWith('new:')) setTodo(null); show(ref, boxes); }),
    openOnDay: (ref, boxes) => guard(() => { setTabNow('day'); setTodo(null); if (query) { setQueryNow(''); setPath(['tickets:all'], 'register'); } show(ref, boxes, day, 'day'); }),
    into: (ref, boxes) => guard(() => { straight.current = boxes ? ref : null; setPath([...path, ref]); setForm(canForm(day, ref) && (!!boxes || startsEmpty(day, ref))); }),
    back: () => guard(() => { if (path.length < 2) return; setForm(startsEmpty(day, path[path.length - 2])); setPath(path.slice(0, -1)); }),
    close: () => guard(() => { setForm(false); setTodo(null); setPath(tab === 'day' ? [] : [path[0]]); }),
    canEdit: (ref) => canForm(day, ref),
    edit: () => { straight.current = null; if (path.length && canForm(day, path[path.length - 1])) setForm(true); },
    endEdit: (stay) => {
      editor.current = null;
      if (held.current.form) { held.current = { calls: [], form: false, fresh: false }; setUnsaved(false); }
      const at = path[path.length - 1];
      // Nothing there yet: back to what was open before it. In Left to Do the job stays picked, a dash with its keys.
      if (!stay && path.length > 1 && straight.current === at) setPath(path.slice(0, -1));
      else if (!stay && at && startsEmpty(day, at) && !(todo && path.length === 1)) setPath(path.length > 1 ? path.slice(0, -1) : tab === 'day' ? before.current : path);
      setForm(false);
    },
    agree: (what) => {
      agreedAt.current = performance.now();
      if (what === 'expenses') confirm(waitingIds(expensesOf(day)), true);
      else if (what === 'checks') confirm(waitingIds(checksIn(day)), true);
      else if (what === 'noExpenses') save('No Expenses', (d) => ({ ...d, noExpenses: true }), { reopen: false });
      else save('No Checks', (d) => ({ ...d, noChecks: true }));
    },
    undoConfirm: () => {
      const c = confirmed.current;
      if (c && c.day === dayId) confirm(c.ids, false);
    },
    finish: () => guard(() => {
      if (left(day).some((t) => t.holds)) return value.showTodo();
      save('Finished', (d) => ({ ...d, isFinished: true, finished: [...d.finished, { at: now(), short: sums(d).short, copy: d }] }), { path: [] });
      setTodo(null);
    }),
    reopen: () => save('Reopened', (d) => d),
    showTodo: () => guard(() => {
      const list = left(day);
      setTabNow('day');
      setTodo(list);
      const first = list.find((t) => openerOf(openers, day, t.opens));
      if (first) { setPath([first.opens], 'day'); setForm(startsEmpty(day, first.opens)); }
    }),
    asking: !!ask,
    answer: (how) => {
      const act = ask;
      setAsk(null);
      if (how === 'keep' || !act) return;
      saved.current = true;
      if (how === 'save' && (!editor.current?.save() || !saved.current)) return;
      if (held.current.form && saved.current) { held.current = { calls: [], form: false, fresh: false }; setUnsaved(false); }
      editor.current = null;
      act();
    },
    setEditor: (e) => { editor.current = e; },
    setQuery: (q) => {
      if (q && !query) cameFrom.current = tab;
      // The boxes would go with what the search puts in their place.
      if (q !== query && editor.current?.dirty) return guard(() => value.setQuery(q));
      setQueryNow(q);
      if (!q) setPath(['tickets:all'], 'register');
      if (q) { setTabNow('register'); setForm(false); } else if (query) setTabNow(cameFrom.current);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** A form tells the page whether something is typed, and how to save it, so nothing typed is ever lost by pressing elsewhere. */
export function useEditor(dirty: boolean, save: () => boolean) {
  const { setEditor } = useReport();
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => { setEditor({ dirty, save: () => latest.current() }); }, [dirty]); // eslint-disable-line
  useEffect(() => () => setEditor(null), []); // eslint-disable-line
}
