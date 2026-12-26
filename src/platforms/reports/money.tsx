import { Facts, Key, Open, Sides, Table } from './parts';
import { EXPENSE_KINDS, FIELD_NAMES, cents, countOf, dollars, expensesOf, money, shortWord, sums, waiting, type Day, type Field, type Payment } from './model';
import { keyOf, useReport, type Openers } from './state';
import { TICKET_LISTS, figureOpeners } from './figures';
import { drawerFor, ticketsFor } from './tickets';
import { PaymentTable, payOpeners } from './pay';
import { countOpeners } from './counts';
import { Unlisted, fixOpeners } from './fixing';
import { pageOpeners } from './pages';

/* What the money lines open to: expenses, account payments, Short / Over and history. The openers of every part meet here. */

const total = (list: Payment[]) => cents(list.reduce((n, p) => n + p.amount, 0));

/** The payments behind one line: Vendor Payouts, or Payroll. What was paid by check is listed, not counted: it left no cash. */
function OutView({ id }: { id: string }) {
  const r = useReport(), list = r.day.payments.filter((p) => p.kind === keyOf(id) && !p.error), cash = list.filter((p) => p.by === 'Cash'), rest = list.filter((p) => p.by !== 'Cash' && !EXPENSE_KINDS.includes(p.kind));
  return <Open id={id} amount={dollars(total(cash))}>{cash.length > 0 && <PaymentTable list={cash} />}{rest.length > 0 && <PaymentTable title="Not From the Drawer" list={rest} />}</Open>;
}
const byHow = (list: Payment[]) => (['Cash', 'EFT', 'Check'] as const).map((b) => ({ name: b as string, value: money(total(list.filter((p) => p.by === b))), n: list.filter((p) => p.by === b).length })).filter((x) => x.n);
function ExpensesView({ id }: { id: string }) {
  const r = useReport(), d = r.day, s = sums(d), list = expensesOf(d), listed = d.payments.filter((p) => EXPENSE_KINDS.includes(p.kind));
  const waits = waiting(list), done = list.filter((p) => p.from === 'register');
  const key = d.isFinished ? null : waits ? <Key onClick={() => r.agree('expenses')}>Confirm All</Key> : done.length ? <Key onClick={() => r.confirm(done.map((p) => p.id), false)}>Undo Confirm</Key> : !list.length ? (d.noExpenses ? <Key onClick={() => r.save('Expenses not confirmed', (x) => ({ ...x, noExpenses: false }), { reopen: false })}>Undo Confirm</Key> : <Key onClick={() => r.agree('noExpenses')}>No Expenses</Key>) : null;
  return (
    <Open id={id} amount={list.length || d.noExpenses ? dollars(s.expenses) : '–'} keys={key}>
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
    <Open id={id} amount={dollars(sums(d).accountPayments)}>
      {list.length > 0 && <PaymentTable list={list.map((p) => ({ ...p, confirmed: true }))} />}
      {list.length > 1 && <Facts title="By How Paid" rows={byHow(list)} />}
    </Open>
  );
}

function ShortView({ id }: { id: string }) {
  const r = useReport(), d = r.day, s = sums(d), all = ticketsFor(d), log = drawerFor(d);
  const f = (k: Field) => d.figures[k].value ?? 0;
  const expected = s.sales === null || s.cash === null ? null : cents(s.sales - s.storeChecks - f('network') - f('charges') - (s.paidOut ?? 0) - (s.adjustments ?? 0));
  const waits = waiting(expensesOf(d));
  const cashiers = [...new Set(all.map((t) => t.cashier))].sort();
  const cash = (who: string) => all.filter((t) => t.kind === 'sale' && t.paid === 'Cash' && t.cashier === who);
  const sum = (list: { total: number }[]) => cents(list.reduce((n, t) => n + t.total, 0));
  return (
    <Open id={id} amount={s.short === null ? '–' : dollars(Math.abs(s.short))} red={s.short !== null && s.short < 0}>
      <Facts rows={[{ name: 'Expected Cash', value: money(expected) }, { name: 'Sales Cash', value: money(s.salesCash), open: () => r.into('total:deposit') }]} />
      <Table cols={[{ head: 'Cashier' }, { head: 'Cash Tickets', num: true, width: 104 }, { head: 'Cash', num: true, width: 96 }]} rows={cashiers.map((c) => ({ key: c, open: () => r.into(`tickets:cashier=${c}`), cells: [c, cash(c).length, money(sum(cash(c)))] }))} />
      <Table title="Look At" cols={[{ head: '' }, { head: '', num: true, width: 104 }, { head: '', num: true, width: 96 }]} rows={[
        ...(['refunds', 'cardRefunds', 'voids'] as const).map((k) => { const l = all.filter(TICKET_LISTS[k].pick); return { key: k, open: l.length ? () => r.into(`tickets:${k}`) : undefined, cells: [TICKET_LISTS[k].name, l.length, money(sum(l))] }; }),
        ...(log ? [{ key: 'nosales', open: log.noSales.length ? () => r.into('drawer:noSales') : undefined, cells: ['No Sales', log.noSales.length, ''] }] : []),
        { key: 'unlisted', open: d.unlisted.length ? () => r.into('unlisted:day') : undefined, cells: ['Payouts Not on the Report', d.unlisted.length, money(cents(d.unlisted.reduce((n, x) => n + x.amount, 0)))] },
        { key: 'waits', open: waits ? () => r.into('total:expenses') : undefined, cells: ['Not Confirmed', waits, money(total(expensesOf(d).filter((p) => !p.confirmed)))] },
      ]} />
    </Open>
  );
}

const inWords = (n: number | null) => (n === null ? '–' : n === 0 ? '0.00' : `${shortWord(n)} ${money(Math.abs(n))}`);
function HistoryView({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id);
  if (k === 'close') {
    const f = (x: Field) => ({ name: FIELD_NAMES[x], value: money(d.figures[x].close) });
    const merchandise = cents(d.departments.reduce((n, x) => n + (x.close?.sales ?? 0), 0) + d.merchandiseOff), fuel = cents(d.grades.reduce((n, g) => n + (g.close?.gross ?? 0) - g.discount, 0));
    return <Open id={id} about={d.closeAt} look={<Key onClick={() => r.into('page:close')}>Open PDF</Key>}><Facts rows={[{ name: 'Merchandise', value: money(merchandise) }, f('draw'), f('scratch'), f('tax'), { name: 'Fuel', value: money(fuel) }, f('network'), f('charges'), f('payouts'), f('certificates'), f('loyalty'), f('rounding')]} /></Open>;
  }
  if (k === 'finished') return <Open id={id} keys={d.isFinished && <Key onClick={r.reopen}>Reopen</Key>}><Table cols={[{ head: 'Finished' }, { head: 'Short / Over', num: true, width: 160 }]} rows={d.finished.map((f, i) => ({ key: String(i), open: () => r.into(`page:copy|${i}`), cells: [f.at, inWords(f.short)] }))} /></Open>;
  if (k === 'late') return <Open id={id}><Table cols={[{ head: 'When', width: 92 }, { head: 'Changed' }, { head: 'Before', num: true, width: 84 }, { head: 'After', num: true, width: 84 }]} rows={d.late.map((c, i) => ({ key: String(i), cells: [c.at, c.what, inWords(c.before), inWords(c.after)] }))} /></Open>;
  return <Open id={id} about={countOf(d.changes.length, 'change')}><Table cols={[{ head: 'When', width: 104 }, { head: 'Changed' }]} rows={[...d.changes].reverse().map((c, i) => ({ key: String(i), cells: [c.at, c.what] }))} /></Open>;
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
  history: { title: (_, k) => HISTORY[k], View: HistoryView },
  ...payOpeners, ...countOpeners, ...fixOpeners, ...pageOpeners,
};
