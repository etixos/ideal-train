import { cents, setFigure, type Charge, type Day, type Field, type Fix } from './model';
import { ticketsFor, type Ticket } from './tickets';

/** Putting a register ticket right: what it moves on the day, and taking it back. The same sums run both ways. */

export const ticketOf = (d: Day, no: string) => ticketsFor(d).find((t) => String(t.no) === no);
/** The charge a ticket was rung to. A ticket taken out of a customer's charges is a charge of its own. */
export function chargeOf(d: Day, t: Ticket): Charge | undefined {
  if (t.paid !== 'Account') return undefined;
  return d.chargeList.find((c) => c.id === `fix-${t.no}`) ?? d.chargeList.find((c) => c.account === t.account && c.receipts.includes(t.total) && !!c.credit === (t.kind === 'refund'));
}
/** The ticket on the same day that takes this one back: the same account and amount, one a charge and one a refund, both still open. */
export function twinOf(d: Day, t: Ticket): Ticket | undefined {
  const mine = chargeOf(d, t);
  if (mine?.state !== 'unverified') return undefined;
  return ticketsFor(d).find((o) => { const c = chargeOf(d, o); return o.no !== t.no && o.total === t.total && c?.state === 'unverified' && c.account === mine.account && !!c.credit !== !!mine.credit; });
}
export const ticketsOf = (d: Day, c: Charge) => ticketsFor(d).filter((t) => t.paid === 'Account' && t.account === c.account && t.kind !== 'void' && chargeOf(d, t)?.id === c.id);

/** The lines a void takes off, with their share of the ticket's tax. */
export function voided(t: Ticket, fix: Fix) {
  const some = fix.lines?.length ? t.lines.filter((_, i) => fix.lines!.includes(i)) : t.lines;
  const taxed = (l: Ticket['lines'][number]) => (l.dept && l.dept !== 'Grocery' ? l.amount : 0);
  const base = t.lines.reduce((n, l) => n + taxed(l), 0);
  const tax = some.length === t.lines.length ? t.tax : base ? cents((t.tax * some.reduce((n, l) => n + taxed(l), 0)) / base) : 0;
  return { lines: some, tax, amount: cents(some.reduce((n, l) => n + l.amount, 0) + tax) };
}

function move(d: Day, t: Ticket, fix: Fix, sign: 1 | -1): Day {
  const shift = (x: Day, k: Field, by: number) => (by ? setFigure(x, k, cents((x.figures[k].value ?? 0) + sign * by)) : x);
  if (fix.what === 'refund') {
    const id = `fix-${t.no}`, payments = d.payments.filter((p) => p.id !== id);
    return { ...d, payments: sign > 0 ? [...payments, { id, kind: 'other', name: `Refund, Ticket ${t.no}`, by: 'Cash', amount: t.total, confirmed: true, from: 'typed', note: fix.why || undefined, ticket: String(t.no) }] : payments };
  }
  if (fix.what === 'void') {
    const off = voided(t, fix);
    let x: Day = {
      ...d, salesReviewed: false,
      departments: d.departments.map((g) => { const mine = off.lines.filter((l) => l.dept === g.name); return mine.length ? { ...g, sales: cents(g.sales - sign * mine.reduce((n, l) => n + l.amount, 0)), items: g.items - sign * mine.reduce((n, l) => n + l.qty, 0) } : g; }),
      grades: d.grades.map((g) => { const mine = off.lines.filter((l) => l.grade === g.name); const cut = cents(mine.reduce((n, l) => n + (l.discount ?? 0), 0)); return mine.length ? { ...g, gallons: cents(g.gallons - sign * mine.reduce((n, l) => n + (l.gallons ?? 0), 0)), gross: cents(g.gross - sign * (mine.reduce((n, l) => n + l.amount, 0) + cut)), discount: cents(g.discount - sign * cut) } : g; }),
    };
    x = shift(x, 'tax', -off.tax);
    for (const k of ['draw', 'scratch'] as const) x = shift(x, k, -off.lines.filter((l) => l.lottery === k).reduce((n, l) => n + l.amount, 0));
    return x;
  }
  const to = fix.paidWith;
  // A charge and its refund that cancel move no money: both only leave what is open.
  if (to === 'Cancel With Refund' || to === 'Cancel With Charge') {
    const c = chargeOf(d, t);
    return !c ? d : { ...d, chargeList: d.chargeList.map((y) => (y.id !== c.id ? y : sign > 0 ? { ...y, was: y.state, state: 'settled' } : { ...y, state: y.was ?? 'unverified', was: undefined })) };
  }
  if (to === 'Customer') {
    const c = chargeOf(d, t);
    return !c ? d : { ...d, chargeList: d.chargeList.map((y) => (y.id !== c.id ? y : sign > 0 ? { ...y, was: y.state, state: 'assigned', customer: fix.customer } : { ...y, state: y.was ?? 'unverified', customer: undefined, was: undefined })) };
  }
  let x = d;
  if (t.paid === 'Card' && to !== 'Card') x = shift(x, 'network', -t.total);
  if (t.paid !== 'Card' && to === 'Card') x = shift(x, 'network', t.total);
  if (to === 'Not Paid') x = shift(x, 'driveOff', t.total);
  if (t.paid === 'Account') {
    x = shift(x, 'charges', -t.total);
    const id = `fix-${t.no}`, c = chargeOf(d, t);
    if (c && sign > 0) {
      const alone = c.receipts.length === 1, i = c.receipts.indexOf(t.total);
      x = { ...x, chargeList: alone ? x.chargeList.map((y) => (y.id === c.id ? { ...y, was: y.state, state: 'settled' } : y)) : [...x.chargeList.map((y) => (y.id === c.id ? { ...y, receipts: y.receipts.filter((_, j) => j !== i) } : y)), { id, account: c.account, customer: c.customer, receipts: [t.total], state: 'settled' }] };
    } else if (c) {
      const own = c.id === id, home = own ? x.chargeList.find((y) => y.id !== id && y.account === c.account && y.state !== 'settled') : undefined;
      x = { ...x, chargeList: home ? x.chargeList.filter((y) => y.id !== id).map((y) => (y.id === home.id ? { ...y, receipts: [...y.receipts, t.total] } : y)) : x.chargeList.map((y) => (y.id === c.id ? { ...y, state: y.was ?? (y.account === 'Account Error' ? 'unverified' : 'assigned'), was: undefined } : y)) };
    }
  }
  return x;
}
function put(d: Day, no: string, fix: Fix | null): Day {
  const t = ticketOf(d, no);
  if (!t) return d;
  const was = d.fixes[no];
  let x = was ? move(d, t, was, -1) : d;
  if (fix) x = move(x, t, fix, 1);
  const fixes = { ...x.fixes };
  if (fix) fixes[no] = fix; else delete fixes[no];
  return { ...x, fixes };
}
/** A change to a fix takes the old one off and puts the new one on, in one step. A cancelled pair goes and comes back together. */
export function applyFix(d: Day, no: string, fix: Fix | null): Day {
  const t = ticketOf(d, no);
  if (!t) return d;
  const old = d.fixes[no]?.with;
  let x = d;
  if (old) x = put(put(x, old, null), no, null);
  const cancels = fix?.paidWith === 'Cancel With Refund' || fix?.paidWith === 'Cancel With Charge';
  if (!fix || !cancels) return put(x, no, fix);
  const twin = twinOf(x, t);
  if (!twin) return d;
  const other = String(twin.no);
  return put(put(x, no, { ...fix, with: other }), other, { ...fix, paidWith: fix.paidWith === 'Cancel With Refund' ? 'Cancel With Charge' : 'Cancel With Refund', with: no });
}
export const FIX_NAMES = { payment: 'Wrong Payment', refund: 'Refund Given', void: 'Void' } as const;
