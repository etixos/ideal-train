import type { ReactNode } from 'react';
import { cx } from '../../ui';
import { arrivalFor } from '../reportsDay';
import { Form, Key, Open, Table } from './parts';
import { changeRequest } from './counts';
import { sold } from './figures';
import { ticketOf } from './fixes';
import { dayLines, type Row, type Section } from './lines';
import { DRAWER_KINDS, EXPENSE_KINDS, FIELD_NAMES, KIND_NAMES, acceptClose, cents, chargeSum, dayName, dollars, live, missing, money, REQUIRED, sums, type Day, type Field } from './model';
import { owes } from './pay';
import { keyOf, useReport, type Openers } from './state';
import { savePdf, type Sheet, type SheetPart } from './pdf';
import { clock, ticketsFor } from './tickets';

/* What the page prints, opens or brings in: plain made-up sheets of paper, and the Store Close. */

const Paper = ({ children, narrow }: { children: ReactNode; narrow?: boolean }) => <div className={cx('rep-paper', narrow && 'is-narrow')}>{children}</div>;
const Pair = ({ name, value, strong, more }: { name: ReactNode; value?: ReactNode; strong?: boolean; more?: ReactNode }) => <div className={cx('rep-paper__row', strong && 'is-strong')}><span>{name}</span>{more && <span>{more}</span>}<span>{value}</span></div>;

/** The one-page report, from the same lines the page shows, and what the page keeps a press deeper: what was charged, received and paid. */
export function paperOf(d: Day): Sheet {
  const all = dayLines(d);
  const row = (x: Row) => ({ name: [x.name, x.check && `CHK ${x.check}`, x.tag !== 'Check' && x.tag, x.words].filter(Boolean).join(', '), more: x.gallons, value: x.value, strong: x.kind !== 'line' || x.strong, head: x.kind === 'group' });
  const section = (s: Section): SheetPart => ({ name: s.name, rows: s.rows.filter((r) => !r.struck).map((r) => (r.kind === 'heads' ? { name: '', more: 'Gallons', value: 'Sales', strong: true } : row(r))) });
  const of = (...ids: string[]) => all.filter((s) => ids.includes(s.id) && s.rows.length).map(section);
  const customers = [...new Set(d.chargeList.filter((c) => c.state !== 'settled').map((c) => c.customer ?? c.account))].map((name) => ({ name, value: money(d.chargeList.filter((c) => c.state !== 'settled' && (c.customer ?? c.account) === name).reduce((n, c) => cents(n + chargeSum(c)), 0)) }));
  // One store check is already on the page as Store Checks. More than one are told apart here.
  const checks = live(d).filter((p) => p.kind === 'storeCheck').length;
  const other = live(d).filter((p) => (p.kind !== 'storeCheck' || checks > 1) && !EXPENSE_KINDS.includes(p.kind) && p.kind !== 'account').map((p) => ({ name: [p.name, p.name !== KIND_NAMES[p.kind] && KIND_NAMES[p.kind], p.checkNo ? `CHK ${p.checkNo}` : p.by].filter(Boolean).join(', '), value: money(DRAWER_KINDS.includes(p.kind) ? -p.amount : p.amount) }));
  const part = (name: string, rows: SheetPart['rows']): SheetPart[] => (rows.length ? [{ name, rows }] : []);
  return {
    head: ['DIAMOND STOP', dayName(d.id), d.isFinished ? 'Finished' : 'Not Finished'],
    columns: [
      [...of('sales'), ...part('Gallons Received', (d.events.delivery ?? []).map(([name, n]) => ({ name, value: money(n, 0) }))), ...part('Account Charges', customers)],
      [...of('revenue', 'expenses', 'payments', 'deposit'), ...part('Other Payments', other), ...of('notes')],
    ],
  };
}
function DayPaper({ sheet }: { sheet: Sheet }) {
  return (
    <Paper>
      <header><strong>{sheet.head[0]}</strong><span>{sheet.head[1]}</span><span>{sheet.head[2]}</span></header>
      <div className="rep-paper__two">
        {sheet.columns.map((parts, i) => <div key={i}>{parts.map((s) => (
          <section key={s.name}>
            <h5>{s.name}</h5>
            {s.rows.map((x, n) => (x.head ? <h6 key={n}>{x.name}</h6> : <Pair key={n} strong={x.strong} name={x.name} more={x.more} value={x.value} />))}
          </section>
        ))}</div>)}
      </div>
    </Paper>
  );
}
function ClosePaper({ d }: { d: Day }) {
  const f = (k: Field) => <Pair key={k} name={FIELD_NAMES[k]} value={money(d.figures[k].close)} />;
  return (
    <Paper narrow>
      <header><strong>Store Close</strong><span>{dayName(d.id)}</span><span>{d.closeAt}</span></header>
      <h5>Departments</h5>{d.departments.map((x) => <Pair key={x.name} name={x.name} more={x.close?.items} value={money(x.close?.sales)} />)}
      <h5>Fuel</h5>{d.grades.map((g) => <Pair key={g.name} name={g.name} more={money(g.close?.gallons)} value={money(g.close?.gross)} />)}
      <h5>Totals</h5>{(['scratch', 'draw', 'payouts', 'tax', 'network', 'charges', 'certificates', 'rounding'] as Field[]).map(f)}
    </Paper>
  );
}
function TicketPaper({ d, no }: { d: Day; no: string }) {
  const t = ticketOf(d, no);
  if (!t) return null;
  return (
    <Paper narrow>
      <header><strong>DIAMOND STOP</strong><span>{dayName(d.id)}, {clock(t.time)}</span><span>Ticket {no}</span></header>
      {t.lines.map((l, i) => <Pair key={i} name={l.name} more={l.gallons ? `${money(l.gallons)} GAL` : l.qty} value={money(cents(l.amount + (l.discount ?? 0)))} />)}
      {t.lines.filter((l) => l.discount).map((l, i) => <Pair key={i} name="Discount" value={money(-l.discount!)} />)}
      {t.tax > 0 && <Pair name="Tax" value={money(t.tax)} />}
      <Pair strong name="Total" value={dollars(t.total)} />
      <Pair name={t.paid === 'Card' ? t.card : t.paid === 'Account' ? t.account : 'Cash'} value={money(t.total)} />
      {d.fixes[no] && <p>Edited: {d.fixes[no].why}</p>}
    </Paper>
  );
}

/** The register's own roll around one ticket: what was rung just before it and just after. */
function JournalPaper({ d, no }: { d: Day; no: string }) {
  const t = ticketOf(d, no);
  if (!t) return null;
  const roll = ticketsFor(d).filter((x) => x.register === t.register).sort((a, b) => a.time - b.time || a.no - b.no), at = roll.findIndex((x) => x.no === t.no);
  return (
    <Paper>
      <header><strong>Register {t.register}</strong><span>{dayName(d.id)}</span></header>
      {roll.slice(Math.max(0, at - 6), at + 7).map((x) => <Pair key={x.no} strong={x.no === t.no} name={`${clock(x.time)}  ${sold(x)}`} more={`Ticket ${x.no}`} value={money(x.total)} />)}
    </Paper>
  );
}

const NAMES: Record<string, string> = { report: 'Daily Report', slip: 'Change Request', close: 'Store Close', receipt: 'Receipt', journal: 'Journal', copy: 'Finished Copy' };
function PageView({ id }: { id: string }) {
  const r = useReport(), d = r.day, [k, a, b] = keyOf(id).split('|');
  const print = <Key onClick={() => window.print()}>Print</Key>;
  if (k === 'account') {
    const list = Object.keys(r.days).sort().reverse().flatMap((day) => live(r.days[day]).filter((p) => p.kind === 'account' && p.name === a).map((p) => ({ day, p })));
    return <Open id={id} amount={dollars(owes(r.days, a))} about="Owes"><Table cols={[{ head: 'Payments' }, { head: 'Paid By', width: 72 }, { head: 'Amount', num: true, width: 96 }]} rows={list.map(({ day, p }) => ({ key: p.id, cells: [dayName(day), p.by, money(p.amount)] }))} /></Open>;
  }
  if (k === 'journal') {
    const t = ticketOf(d, a);
    return t ? <Open id={id} look={print}><JournalPaper d={d} no={a} /></Open> : null;
  }
  if (k === 'slip') {
    const list = changeRequest(d.drawer ?? {});
    return <Open id={id} look={print}><Paper narrow><header><strong>Change Request</strong><span>{dayName(d.id)}</span></header>{list.map((x) => <Pair key={x.name} name={x.name} value={dollars(x.amount)} />)}<Pair strong name="Total" value={dollars(list.reduce((n, x) => n + x.amount, 0))} /></Paper></Open>;
  }
  if (k === 'paper') {
    const p = d.payments.find((x) => x.id === a);
    return p ? <Open id={id} look={print}><Paper narrow><header><strong>{p.name}</strong><span>{dayName(d.id)}</span><span>{b}</span></header>{p.invoiceNo && <Pair name="Invoice No." value={p.invoiceNo} />}<Pair name="Sample Goods" value={money(p.amount)} /><Pair strong name="Total" value={dollars(p.amount)} /></Paper></Open> : null;
  }
  if (k === 'close') { const c = a === undefined ? d : d.olderCloses[Number(a)]; return c ? <Open id={id} look={print}><ClosePaper d={c} /></Open> : null; }
  if (k === 'receipt') return <Open id={id} look={print}><TicketPaper d={d} no={a} /></Open>;
  const sheet = paperOf(k === 'copy' ? { ...(d.finished[Number(a)]?.copy ?? d), isFinished: true } : d);
  return <Open id={id} look={<><Key onClick={() => savePdf(`Daily Report ${dayName(d.id)}`, sheet)}>Save PDF</Key>{print}</>} wide><DayPaper sheet={sheet} /></Open>;
}

/* The Store Close, coming in */

function ImportForm() {
  const r = useReport(), d = r.day, come = d.newer ?? arrivalFor(d.id), first = !d.closeAt;
  // One column when nothing is on the day yet. Numbers he typed are kept, so then he sees what is there now and what it will be.
  const alone = first && missing(d).length === REQUIRED.length;
  const before = sums(d), after = sums(acceptClose(d, come));
  const f = (k: Field): [string, number | null, number | null] => [FIELD_NAMES[k], d.figures[k].value, acceptClose(d, come).figures[k].value];
  type Line = [string, number | null, number | null];
  const sales: Line[] = [['Merchandise', before.merchandise, after.merchandise], f('draw'), f('scratch'), f('tax'), ['Fuel', before.fuel, after.fuel]], rest: Line[] = [f('network'), f('charges'), f('payouts'), f('certificates'), f('loyalty'), f('rounding')];
  const cells = ([name, a, b]: Line) => (alone ? [name, money(b)] : [name, money(a), money(b), a === null || b === null ? '–' : money(cents(b - a))]);
  const cols = (heads: boolean) => (alone ? [{ head: '' }, { head: '', num: true, width: 128 }] : [{ head: '' }, { head: heads ? 'Now' : '', num: true, width: 88 }, { head: heads ? (first ? 'After' : 'Newer') : '', num: true, width: 88 }, { head: heads ? 'Change' : '', num: true, width: 64 }]);
  const lines = (list: Line[]) => list.map((x) => ({ key: x[0], cells: cells(x) }));
  const save = () => { r.save(first ? 'Store Close imported' : 'Newer Store Close accepted', (x) => acceptClose(x, come), { path: ['history:close'] }); return true; };
  return (
    <Form title={first ? 'Import Store Close' : 'Newer Store Close'} dirty={false} onSave={save} word="Accept">
      <div className="rep-table-gap rep-stack">
        <Table cols={cols(true)} rows={lines(sales)} total={cells(['Total Sales', before.sales, after.sales])} />
        <Table cols={cols(false)} rows={lines(rest)} />
      </div>
    </Form>
  );
}
const ImportView = ({ id }: { id: string }) => { const { day } = useReport(); return <Open id={id} about={day.newer ? day.newer.closeAt : day.closeAt ? 'Already imported' : undefined} />; };

export const pageOpeners: Openers = {
  page: { title: (d, k) => { const [a, b, c] = k.split('|'); return a === 'account' ? b : a === 'paper' ? c : NAMES[a] + (a === 'copy' && d.finished.length > 1 ? ` ${Number(b) + 1}` : ''); }, View: PageView },
  import: { title: (d) => (d.newer ? 'Newer Store Close' : 'Store Close'), View: ImportView, Form: ImportForm, fixed: (d) => !!d.closeAt && !d.newer, empty: () => true },
};
