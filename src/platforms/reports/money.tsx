import { Facts, Key, Open, Sides, Table, Words } from './parts';
import { EXPENSE_KINDS, FIELD_NAMES, cents, checksIn, countOf, dayName, dollars, expenseList, expensesKnown, expensesOf, money, paymentsKnown, shortWord, sums, waiting, type Day, type Field, type Payment } from './model';
import { keyOf, useReport, type Openers } from './state';
import { TICKET_LISTS, figureOpeners } from './figures';
import { drawerFor, ticketsFor } from './tickets';
import { PaymentTable, payOpeners } from './pay';
import { countOpeners } from './counts';
import { Unlisted, fixOpeners } from './fixing';
import { pageOpeners, paperOf } from './pages';
import { savePdf } from './pdf';

/* What the money lines open to: expenses, account payments, Short / Over and history. The openers of every part meet here. */

const total = (list: Payment[]) => cents(list.reduce((n, p) => n + p.amount, 0));

/** The payments behind one line: Vendor Payouts, or Payroll. What was paid by check is listed, not counted: it left no cash. */
function OutView({ id }: { id: string }) {
  const r = useReport(), list = r.day.payments.filter((p) => p.kind === keyOf(id) && !p.error), cash = list.filter((p) => p.by === 'Cash'), rest = list.filter((p) => p.by !== 'Cash' && !EXPENSE_KINDS.includes(p.kind));
  return <Open id={id} amount={dollars(total(cash))}>{cash.length > 0 && <PaymentTable list={cash} />}{rest.length > 0 && <PaymentTable title="Not From the Drawer" list={rest} />}</Open>;
}
const byHow = (list: Payment[]) => (['Cash', 'EFT', 'Check'] as const).map((b) => ({ name: b as string, value: money(total(list.filter((p) => p.by === b))), n: list.filter((p) => p.by === b).length })).filter((x) => x.n);
function ExpensesView({ id }: { id: string }) {
  const r = useReport(), d = r.day, s = sums(d), list = expensesOf(d), listed = expenseList(d);
  const waits = waiting(list), done = list.filter((p) => p.from === 'register');
  const key = d.isFinished ? null : waits ? <Key onClick={() => r.agree('expenses')}>Confirm All</Key> : done.length ? <Key onClick={() => r.confirm(done.map((p) => p.id), false)}>Undo Confirm</Key> : !list.length ? (d.noExpenses ? <Key onClick={() => { r.agreedAt.current = performance.now(); r.save('Expenses not confirmed', (x) => ({ ...x, noExpenses: false }), { reopen: false }); }}>Undo Confirm</Key> : <Key onClick={() => r.agree('noExpenses')}>No Expenses</Key>) : null;
  return (
    <Open id={id} amount={expensesKnown(d) ? dollars(s.expenses) : '–'} keys={key}>
      {listed.length > 0 && <PaymentTable list={listed} />}
      {list.length > 1 && (
        <Sides>
          <Facts title="By Kind" rows={([['vendor', 'Vendors'], ['expense', 'Store Expenses'], ['payroll', 'Payroll']] as const).map(([k, name]) => ({ name, n: list.filter((p) => p.kind === k) })).filter((x) => x.n.length).map((x) => ({ name: x.name, value: money(total(x.n)) }))} />
          <Facts title="By How Paid" rows={byHow(list)} />
        </Sides>
      )}
    </Open>
  );
}
function PaymentsView({ id }: { id: string }) {
  const d = useReport().day, list = d.payments.filter((p) => p.kind === 'account');
  return (
    <Open id={id} amount={paymentsKnown(d) ? dollars(sums(d).accountPayments) : '–'}>
      {list.length > 0 && <PaymentTable list={list.map((p) => ({ ...p, confirmed: true }))} />}
      {list.length > 1 && <Facts title="By How Paid" rows={byHow(list)} />}
    </Open>
  );
}

/** The sales, less everything that did not leave cash in the drawer. */
function ExpectedView({ id }: { id: string }) {
  const { day: d, into } = useReport(), s = sums(d), f = (k: Field) => d.figures[k].value ?? 0;
  const less = (name: string, n: number, ref: string) => (n ? [{ name, value: money(-n), open: () => into(ref) }] : []);
  return (
    <Open id={id} amount={dollars(s.expected)}>
      <Facts rows={[
        { name: 'Total Sales', value: money(s.sales), open: () => into('total:sales') }, ...less('Store Checks', s.storeChecks, 'total:deposit'), ...less(FIELD_NAMES.network, f('network'), 'fig:network'), ...less(FIELD_NAMES.charges, f('charges'), 'fig:charges'),
        ...less('Paid From the Drawer', s.paidOut ?? 0, 'total:paidOut'), ...less('Adjustments', s.adjustments ?? 0, 'total:adjustments'),
      ]} />
    </Open>
  );
}
function ShortView({ id }: { id: string }) {
  const r = useReport(), d = r.day, s = sums(d), all = ticketsFor(d), log = drawerFor(d);
  const spent = expensesOf(d).filter((p) => !p.confirmed), checks = checksIn(d).filter((p) => !p.confirmed);
  const cash = all.filter((t) => t.kind === 'sale' && t.paid === 'Cash');
  const sum = (list: { total: number }[]) => cents(list.reduce((n, t) => n + t.total, 0));
  // From the cash the cashiers rang to the cash that should be here. What no ticket explains stands on its own line.
  const taken = s.storeChecks + (s.paidOut ?? 0) + (s.adjustments ?? 0), loose = s.expected === null || !cash.length ? 0 : cents(s.expected - sum(cash) + taken);
  const row = (key: string, name: string, n: number | null, ref?: string) => ({ key, open: ref ? () => r.into(ref) : undefined, cells: [name, '', money(n)] });
  const cols = (head: string) => [{ head }, { head: head && 'Cash Tickets', num: true, width: 104 }, { head: head && 'Cash', num: true, width: 96 }];
  return (
    <Open id={id} amount={s.short === null ? '–' : dollars(Math.abs(s.short))} red={s.short !== null && s.short < 0}>
      {cash.length > 0 && <Table cols={cols('Cashier')} total={['Total', cash.length, money(sum(cash))]} rows={[...new Set(cash.map((t) => t.cashier))].sort().map((c) => { const mine = cash.filter((t) => t.cashier === c); return { key: c, open: () => r.into(`tickets:cash=${c}`), cells: [c, mine.length, money(sum(mine))] }; })} />}
      <Table cols={cols('')} rows={[
        ...(cash.length && s.storeChecks ? [row('checks', 'Store Checks', -s.storeChecks, 'total:deposit')] : []),
        ...(cash.length && s.paidOut ? [row('out', 'Paid From the Drawer', -s.paidOut, 'total:paidOut')] : []),
        ...(cash.length && s.adjustments ? [row('adjust', 'Adjustments', -s.adjustments, 'total:adjustments')] : []),
        ...(loose ? [row('loose', 'Not on a Ticket', loose)] : []),
        { ...row('expected', 'Expected Cash', s.expected, 'expected:cash'), total: true }, row('sales', 'Sales Cash', s.salesCash, 'total:deposit'),
        { key: 'short', cells: [<b key="n">{shortWord(s.short)}</b>, '', <b key="v" className={s.short !== null && s.short < 0 ? 'is-red' : undefined}>{money(s.short === null ? null : Math.abs(s.short))}</b>] },
      ]} />
      <Table title="Look At" cols={cols('')} rows={[
        ...(['refunds', 'cardRefunds', 'voids'] as const).map((k) => { const l = all.filter(TICKET_LISTS[k].pick); return { key: k, open: l.length ? () => r.into(`tickets:${k}`) : undefined, cells: [TICKET_LISTS[k].name, l.length, money(sum(l))] }; }),
        ...(log ? [{ key: 'nosales', open: log.noSales.length ? () => r.into('drawer:noSales') : undefined, cells: ['No Sales', log.noSales.length, ''] }] : []),
        { key: 'unlisted', open: d.unlisted.length ? () => r.into('unlisted:day') : undefined, cells: ['Payouts Not on the Report', d.unlisted.length, money(cents(d.unlisted.reduce((n, x) => n + x.amount, 0)))] },
        { key: 'waits', open: spent.length ? () => r.into('total:expenses') : undefined, cells: ['Expenses Not Confirmed', spent.length, money(total(spent))] },
        { key: 'checksWait', open: checks.length ? () => r.into('total:deposit') : undefined, cells: ['Checks Not Confirmed', checks.length, money(total(checks))] },
      ]} />
    </Open>
  );
}

const inWords = (n: number | null) => (n === null ? '–' : n === 0 ? '0.00' : `${shortWord(n)} ${money(Math.abs(n))}`);
const Said = ({ n }: { n: number | null }) => <span className={n !== null && n < 0 ? 'is-red' : undefined}>{inWords(n)}</span>;
/** What one Store Close printed, whatever was changed by hand since. */
function CloseFacts({ d }: { d: Day }) {
  const f = (x: Field) => ({ name: FIELD_NAMES[x], value: money(d.figures[x].close) });
  const merchandise = cents(d.departments.reduce((n, x) => n + (x.close?.sales ?? 0), 0) + d.merchandiseOff), fuel = cents(d.grades.reduce((n, g) => n + (g.close ? g.close.gross - g.close.discount : 0), 0));
  return <Facts rows={[{ name: 'Merchandise', value: money(merchandise) }, f('draw'), f('scratch'), f('tax'), { name: 'Fuel', value: money(fuel) }, f('network'), f('charges'), f('payouts'), f('certificates'), f('loyalty'), f('rounding')]} />;
}
/** Its PDF, or the key that puts one on it. `at` is which of the older ones; none is the one in use. */
function PdfKey({ d, at }: { d: Day; at?: number }) {
  const r = useReport();
  if (d.closePdf) return <Key onClick={() => r.into(at === undefined ? 'page:close' : `page:close|${at}`)}>Open PDF</Key>;
  return r.viewOnly ? null : <Key onClick={() => r.save('Store Close PDF attached', (x) => (at === undefined ? { ...x, closePdf: true } : { ...x, olderCloses: x.olderCloses.map((c, i) => (i === at ? { ...c, closePdf: true } : c)) }), { reopen: false, stay: true })}>Attach PDF</Key>;
}
function OlderCloseView({ id }: { id: string }) {
  const at = Number(keyOf(id)), d = useReport().day.olderCloses[at];
  return d ? <Open id={id} about={d.closeAt} look={<PdfKey d={d} at={at} />}><CloseFacts d={d} /></Open> : null;
}
function HistoryView({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id);
  if (k === 'close') return (
    <Open id={id} about={d.closeAt} look={<PdfKey d={d} />}>
      <CloseFacts d={d} />
      {d.olderCloses.length > 0 && <Words title="Older" rows={d.olderCloses.map((c, i) => ({ name: 'Store Close', value: c.closeAt, open: () => r.into(`olderClose:${i}`) }))} />}
    </Open>
  );
  if (k === 'finished') {
    const now = sums(d).short;
    return (
      <Open id={id} keys={d.isFinished && <Key onClick={r.reopen}>Reopen</Key>}>
        <Table cols={[{ head: 'When' }, { head: 'At Finish', num: true, width: 84 }, { head: 'Now', num: true, width: 84 }, { head: 'Change', num: true, width: 60 }]}
          rows={d.finished.map((f, i) => ({ key: String(i), open: () => r.into(`page:copy|${i}`), act: <Key onClick={() => savePdf(`Daily Report ${dayName(d.id)}`, paperOf({ ...(f.copy ?? d), isFinished: true }))}>Save PDF</Key>, cells: [<span key="w" className="rep-wraps">{f.at}</span>, <Said key="f" n={f.short} />, <Said key="n" n={now} />, f.short === null || now === null ? '–' : money(cents(now - f.short))] }))} />
      </Open>
    );
  }
  if (k === 'late') return <Open id={id}><Table cols={[{ head: 'When', width: 152 }, { head: 'Changed' }, { head: 'Before', num: true, width: 84 }, { head: 'After', num: true, width: 84 }]} rows={d.late.map((c, i) => ({ key: String(i), cells: [c.at, <span key="c" className="rep-wraps">{c.what}</span>, <Said key="b" n={c.before} />, <Said key="a" n={c.after} />] }))} /></Open>;
  return <Open id={id} about={countOf(d.changes.length, 'change')}><Table cols={[{ head: 'When', width: 152 }, { head: 'Changed' }]} rows={[...d.changes].reverse().map((c, i) => ({ key: String(i), cells: [c.at, <span key="c" className="rep-wraps">{c.what}</span>] }))} /></Open>;
}

const HISTORY: Record<string, string> = { close: 'Store Close', changes: 'Changes', finished: 'Finished', late: 'Changes After Finish' };
const OUTS: Record<string, string> = { vendor: 'Vendor Payouts', expense: 'Store Expenses', payroll: 'Payroll', loan: 'Loans', atm: 'ATM Funding', other: 'Other' };

/** Everything a line can open. Give an entry a `Form` and it has an Edit key. */
export const OPENERS: Openers = {
  ...figureOpeners({
    names: { expenses: 'Expenses', payments: 'Account Payments', short: (d: Day) => shortWord(sums(d).short) },
    views: { expenses: ExpensesView, payments: PaymentsView, short: ShortView },
  }),
  out: { title: (_, k) => OUTS[k], View: OutView },
  unlisted: { title: () => 'Payouts Not on the Report', View: ({ id }) => <Open id={id}><Unlisted /></Open> },
  expected: { title: () => 'Expected Cash', View: ExpectedView },
  olderClose: { title: () => 'Store Close', View: OlderCloseView },
  history: { title: (_, k) => HISTORY[k], View: HistoryView },
  ...payOpeners, ...countOpeners, ...fixOpeners, ...pageOpeners,
};
