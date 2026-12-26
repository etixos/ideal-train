import { useEffect } from 'react';
import { cx } from '../../ui';
import { OpenItem } from './DayPage';
import { Facts, Fit, Open, Table } from './parts';
import { cents, countOf, dollars, money, type Day } from './model';
import { clock, drawerFor, ticketsFor, type DrawerLog, type Ticket } from './tickets';
import { TICKET_LISTS, hourName, paidBy, sold } from './figures';
import { NO_FILTER, keyOf, useReport, type Filter, type Openers } from './state';

/** The Register tab: looking things up. Only the merchandise discount and a ticket can be edited from here. */

const sum = (l: Ticket[]) => cents(l.reduce((n, t) => n + t.total, 0));
const sales = (d: Day) => ticketsFor(d).filter((t) => t.kind === 'sale');
const fuel = (t: Ticket) => t.lines.some((l) => l.grade);
const FUEL: [string, (t: Ticket) => boolean][] = [['Paid Outside', (t) => t.where === 'Outside'], ['Paid Inside', (t) => t.where === 'Inside'], ['Prepaid', (t) => t.where === 'Prepaid']];

const undone = (t: Ticket) => t.kind === 'void' || t.kind === 'refund';
const people = (d: Day) => sales(d).filter((t) => t.where !== 'Prepaid');
const LINES: { ref: string; name: string; count?: (d: Day) => number }[] = [
  { ref: 'tickets:all', name: 'Tickets', count: (d) => sales(d).length },
  { ref: 'register:customers', name: 'Customers', count: (d) => people(d).length },
  { ref: 'register:fuel', name: 'Fuel Sales', count: (d) => sales(d).filter(fuel).length },
  { ref: 'register:items', name: 'Items', count: (d) => d.departments.reduce((n, x) => n + (x.close?.items ?? 0), 0) },
  { ref: 'register:discounts', name: 'Discounts', count: (d) => sales(d).filter((t) => t.lines.some((l) => l.discount)).length },
  { ref: 'register:voids', name: 'Voids and Refunds', count: (d) => ticketsFor(d).filter(undone).length },
  { ref: 'register:drawer', name: 'Drawer' },
];

function RegisterView({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id), list = sales(d);
  const go = (t: Ticket) => () => r.into(`ticket:${t.no}`);
  if (!ticketsFor(d).length) return <Open id={id} amount="–" />;
  if (k === 'customers') {
    const all = people(d), hours = [...new Set(all.map((t) => Math.floor(t.time / 60)))].sort((a, b) => a - b).map((h) => ({ h, l: all.filter((t) => Math.floor(t.time / 60) === h) }));
    return <Open id={id} about={countOf(all.length, 'customer')}><Table cols={[{ head: 'Hour' }, { head: 'Customers', num: true, width: 96 }, { head: 'Sales', num: true, width: 96 }]} rows={hours.map(({ h, l }) => ({ key: String(h), open: () => r.into(`tickets:hour=${h}`), cells: [hourName(h), l.length, money(sum(l))] }))} /></Open>;
  }
  if (k === 'drawer') {
    const log = drawerFor(d)!, at = (l: DrawerLog['open'], n: 1 | 2) => { const x = l.find((y) => y.register === n); return x ? clock(x.time) : '–'; };
    return (
      <Open id={id}>
        <Table cols={[{ head: 'Drawer' }, { head: 'Times', num: true, width: 72 }, { head: 'Amount', num: true, width: 96 }]} rows={DRAWER.map(([key, name]) => ({ key, open: () => r.into(`drawer:${key}`), cells: [name, log[key].length, key === 'noSales' ? '' : money(cents(log[key].reduce((n, x) => n + (x.amount ?? 0), 0)))] }))} />
        <Table cols={[{ head: 'Register' }, { head: 'Opened', num: true, width: 96 }, { head: 'Closed', num: true, width: 96 }]} rows={([1, 2] as const).map((n) => ({ key: String(n), cells: [`Register ${n}`, at(log.open, n), at(log.close, n)] }))} />
      </Open>
    );
  }
  if (k === 'fuel') {
    const mine = list.filter(fuel), cols = (head: string) => [{ head }, { head: 'Tickets', num: true, width: 72 }, { head: 'Sales', num: true, width: 96 }];
    const row = (name: string, ref: string, l: Ticket[]) => ({ key: name, open: l.length ? () => r.into(ref) : undefined, cells: [name, l.length, money(sum(l))] });
    return (
      <Open id={id} amount={dollars(sum(mine))} about={countOf(mine.length, 'ticket')}>
        <Table cols={cols('Where')} rows={FUEL.map(([name, pick]) => row(name, `tickets:where=${name.replace('Paid ', '')}`, mine.filter(pick)))} />
        <Table cols={cols('Paid By')} rows={['Card', 'Cash', 'Account'].map((how) => row(how, `tickets:fuel=${how}`, mine.filter((t) => t.paid === how)))} />
        <Facts rows={[{ name: 'Drive Off', value: money(d.figures.driveOff.value), open: d.figures.driveOff.value ? () => r.into('fig:driveOff') : undefined }]} />
      </Open>
    );
  }
  if (k === 'items') {
    const items = new Map<string, { dept: string; qty: number; amount: number }>();
    list.flatMap((t) => t.lines).filter((l) => l.dept).forEach((l) => { const x = items.get(l.name) ?? { dept: l.dept!, qty: 0, amount: 0 }; x.qty += l.qty; x.amount += l.amount; items.set(l.name, x); });
    return <Open id={id} about={countOf([...items.values()].reduce((n, x) => n + x.qty, 0), 'item')}><Table cols={[{ head: 'Item' }, { head: 'Department', width: 168 }, { head: 'Qty', num: true, width: 64 }, { head: 'Sales', num: true, width: 96 }]} rows={[...items].sort((a, b) => b[1].amount - a[1].amount).map(([name, x]) => ({ key: name, open: () => r.into(`item:${x.dept}|${name}`), cells: [name, x.dept, x.qty, money(cents(x.amount))] }))} />
      <Table title="Look At" cols={[{ head: '' }, { head: '', num: true, width: 64 }, { head: '', num: true, width: 96 }]} rows={(['unknown', 'typed'] as const).map((x) => { const l = list.filter(TICKET_LISTS[x].pick); return { key: x, open: l.length ? () => r.into(`tickets:${x}`) : undefined, cells: [TICKET_LISTS[x].name, l.length, money(sum(l))] }; })} /></Open>;
  }
  if (k === 'discounts') {
    const cut = list.filter((t) => t.lines.some((l) => l.discount)), off = (t: Ticket) => cents(t.lines.reduce((n, l) => n + (l.discount ?? 0), 0));
    return (
      <Open id={id} about={countOf(cut.length, 'ticket')}>
        <Facts rows={[{ name: 'Merchandise Discounts', value: money(cents(-(d.figures.otherDiscounts.value ?? 0))), open: () => r.into('fig:otherDiscounts') }, { name: 'Fuel Discounts', value: money(cents(cut.reduce((n, t) => n + off(t), 0))), open: cut.length ? () => r.into('tickets:fuelDiscounts') : undefined }]} />
        <Table title="Fuel Discounts" cols={[{ head: 'Time', width: 80 }, { head: 'Sold' }, { head: 'Discount', num: true, width: 96 }]} rows={cut.map((t) => ({ key: String(t.no), open: go(t), cells: [clock(t.time), sold(t), money(off(t))] }))} />
      </Open>
    );
  }
  const back = ticketsFor(d).filter(undone);
  return <Open id={id} about={countOf(back.length, 'ticket')}><Table cols={[{ head: 'Time', width: 80 }, { head: 'Sold' }, { head: 'Kind', width: 72 }, { head: 'Amount', num: true, width: 96 }]} rows={back.map((t) => ({ key: String(t.no), open: go(t), cells: [clock(t.time), sold(t), t.kind === 'void' ? 'Void' : 'Refund', money(t.total)] }))} /></Open>;
}
const DRAWER = [['payouts', 'Lottery Payouts'], ['loans', 'Safe Loans'], ['drops', 'Safe Drops'], ['noSales', 'No Sales']] as const;
function DrawerView({ id }: { id: string }) {
  const { day } = useReport(), log = drawerFor(day), list = log?.[keyOf(id) as 'loans'] ?? [], has = list.some((x) => x.amount !== undefined);
  return <Open id={id} amount={has ? dollars(cents(list.reduce((n, x) => n + (x.amount ?? 0), 0))) : undefined} about={countOf(list.length, 'time')}><Table cols={[{ head: 'Time', width: 96 }, { head: 'Register' }, { head: has ? 'Amount' : '', num: true, width: 96 }]} rows={list.map((x, i) => ({ key: String(i), cells: [clock(x.time), `Register ${x.register}`, has ? money(x.amount) : ''] }))} /></Open>;
}
export const REGISTER_OPENERS: Openers = {
  register: { title: (_, k) => LINES.find((l) => keyOf(l.ref) === k)?.name ?? '', View: RegisterView },
  drawer: { title: (_, k) => DRAWER.find(([x]) => x === k)?.[1] ?? '', View: DrawerView },
};

/* Search and Filter */

type Kind = keyof Filter;
const kindOfTicket: Record<string, (t: Ticket) => boolean> = { Merchandise: (t) => t.lines.some((l) => l.dept), Fuel: (t) => t.lines.some((l) => l.grade), Lottery: (t) => t.lines.some((l) => l.lottery) };
const TIMES: Record<string, [number, number]> = { 'Before Noon': [0, 720], 'Noon to 5 PM': [720, 1020], 'After 5 PM': [1020, 1440] };
const AMOUNTS: Record<string, [number, number]> = { 'Under $10': [0, 10], '$10 to $50': [10, 50], 'Over $50': [50, Infinity] };
export const FILTERS: [Kind, string, string[]][] = [
  ['sort', 'Sort', ['Latest', 'Earliest', 'Largest', 'Smallest']], ['type', 'Type', ['All', ...Object.keys(kindOfTicket)]], ['tender', 'Paid By', ['All', 'Cash', 'Card', 'Account']],
  ['rung', 'Rung At', ['All', 'Register 1', 'Register 2']], ['time', 'Time', ['All', ...Object.keys(TIMES)]], ['amount', 'Amount', ['All', ...Object.keys(AMOUNTS)]],
];
export const filtersOn = (f: Filter) => (Object.keys(f) as Kind[]).filter((k) => f[k] !== NO_FILTER[k]).length;
const within = (n: number, r?: [number, number]) => !r || (n >= r[0] && n < r[1]);
function find(d: Day, q: string, f: Filter): Ticket[] {
  const list = ticketsFor(d).filter((t) => (!q || [sold(t), String(t.no), `register ${t.register}`, paidBy(t), t.account ?? '', money(t.total)].some((x) => x.toLowerCase().includes(q)))
    && (f.type === 'All' || kindOfTicket[f.type](t)) && (f.tender === 'All' || t.paid === f.tender) && (f.rung === 'All' || f.rung === `Register ${t.register}`) && within(t.time, TIMES[f.time]) && within(t.total, AMOUNTS[f.amount]));
  return f.sort === 'Latest' ? list : [...list].sort((a, b) => (f.sort === 'Earliest' ? a.time - b.time : f.sort === 'Largest' ? b.total - a.total : a.total - b.total));
}

export function RegisterPage() {
  const r = useReport(), d = r.day, q = r.query.trim().toLowerCase(), looking = !!q || filtersOn(r.filter) > 0;
  const any = ticketsFor(d).length > 0;
  const found = looking ? find(d, q, r.filter) : [];
  // The first one found opens by itself, so the right side is never blank while something matches.
  const first = found[0]?.no, has = found.some((t) => r.path[0] === `ticket:${t.no}`);
  useEffect(() => { if (looking && first !== undefined && !has) r.open(`ticket:${first}`, false); }, [looking, first, has]); // eslint-disable-line
  const line = (ref: string, inside: React.ReactNode, on: boolean, act: () => void, two = false) => <button key={ref} type="button" data-ref={ref} aria-pressed={on} className={cx('rep-line', 'rep-line--line', on && 'is-on', two && 'is-two')} onClick={act}>{inside}</button>;
  return (
    <div className="rep-sheet rep-sheet--open">
      <div className="rep-list" data-scroll="list">
        <div className="rep-list__in">
          <section className="rep-section">
            <header className="rep-section__head"><h3>{looking ? 'Tickets' : 'Register'}</h3>{looking && found.length > 0 && <span className="rep-found">{found.length > 60 ? `60 of ${countOf(found.length, 'ticket')}` : countOf(found.length, 'ticket')}</span>}</header>
            {looking
              ? found.length ? found.slice(0, 60).map((t) => line(`ticket:${t.no}`, <><span className="rep-line__name"><span className="rep-line__first"><Fit>{sold(t)}</Fit></span><span className="rep-line__second"><span className="rep-quiet">{clock(t.time)}, {paidBy(t)}</span></span></span><span className="rep-line__value">{money(t.total)}</span></>, r.path[0] === `ticket:${t.no}`, () => r.open(`ticket:${t.no}`), true)) : <div className="rep-line rep-quiet">No Matches</div>
              : LINES.map((l) => line(l.ref, <><span className="rep-line__name"><span className="rep-line__first">{l.name}</span></span>{l.count && <span className="rep-line__value">{any ? l.count(d).toLocaleString('en-US') : '–'}</span>}</>, r.path[0] === l.ref, () => r.open(l.ref)))}
          </section>
        </div>
      </div>
      {looking && !has ? <div className="rep-item" /> : <OpenItem />}
    </div>
  );
}
