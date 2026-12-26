import { useState } from 'react';
import { Choose, Field, Form, Key, NoteText, Open, Table, Tick, Under, Words } from './parts';
import { CUSTOMERS, cents, chargeSum, countOf, dollars, money, offWaits, putPayment, salesOff, sums, type Charge, type Day, type Fix, type PaidWith } from './model';
import { FIX_NAMES, applyFix, chargeOf, ticketOf, ticketsOf, twinOf, voided } from './fixes';
import { keyOf, useReport, type Openers } from './state';
import { TicketLines, TicketTable, TicketView, facts, paidBy } from './figures';
import { clock, type Ticket } from './tickets';

/* Putting things right: a register ticket, whose charge it is, and sales that do not add up. */

const same = (a: Fix | null, b: Fix) => !!a && a.what === b.what && a.paidWith === b.paidWith && (a.customer ?? '') === (b.customer ?? '') && a.why === b.why && String(a.lines ?? '') === String(b.lines ?? '');

/** Which sale it was: when, where and how it was paid. */
const which = (t: Ticket) => `${clock(t.time)}, Register ${t.register}, ${t.cashier}, ${paidBy(t)}`;
export function TicketForm({ id }: { id: string }) {
  const r = useReport(), d = r.day, no = keyOf(id), t = ticketOf(d, no)!, was = d.fixes[no], charge = chargeOf(d, t);
  const [what, setWhat] = useState<Fix['what'] | null>(was?.what ?? (charge ? 'payment' : null));
  const [paidWith, setPaidWith] = useState<PaidWith | null>(was?.paidWith ?? null);
  const [customer, setCustomer] = useState(was?.customer ?? '');
  const [lines, setLines] = useState<number[]>(was?.lines ?? []);
  const [why, setWhy] = useState(was?.why ?? '');
  const [tried, setTried] = useState(false);
  const now: Fix | null = what && { what, why: why.trim(), ...(what === 'payment' && paidWith ? { paidWith, ...(paidWith === 'Customer' ? { customer: customer.trim() } : {}) } : {}), ...(what === 'void' && lines.length && lines.length < t.lines.length ? { lines } : {}) };
  const errors = {
    what: what ? null : 'Needed', paidWith: what !== 'payment' || paidWith ? null : 'Needed',
    customer: what !== 'payment' || paidWith !== 'Customer' ? null : !customer.trim() ? 'Needed' : customer.trim() in CUSTOMERS ? null : 'No customer by that name', why: why.trim() ? null : 'Needed',
  };
  const dirty = was ? !same(now, was) : !!(paidWith || why || lines.length || (what && what !== (charge ? 'payment' : null)));
  const save = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean) || !now) return false;
    r.save(`Ticket ${no} ${was ? 'changed' : 'edited'}, ${FIX_NAMES[now.what]}, ${money(now.what === 'void' ? voided(t, now).amount : t.total)}`, (x) => applyFix(x, no, now), { reopen: false });
    return true;
  };
  const paid = t.paid === 'Card' ? 'Card' : t.paid;
  // A sale rung to an account may be a customer's, money another ticket already took, or one side of a pair that cancels.
  const pairs = !!twinOf(d, t) || !!was?.with, credit = t.kind === 'refund';
  const ways: PaidWith[] = credit ? ['Customer', ...(pairs ? ['Cancel With Charge' as const] : [])] : charge ? ['Customer', 'Paid Later', 'Cash', 'Card', 'Not Paid', ...(pairs ? ['Cancel With Refund' as const] : [])] : (['Cash', 'Card', 'Not Paid'] as PaidWith[]).filter((x) => x !== paid);
  return (
    <Form title={`Edit Ticket ${no}`} amount={dollars(t.total)} about={which(t)} dirty={dirty} onSave={save} reopens={false} start={was && <Key on="foot" onClick={() => r.save(`Ticket ${no} taken back`, (x) => applyFix(x, no, null), { reopen: false })}>Take Back</Key>}>
      {charge?.state === 'unverified' && <div className="rep-table-gap"><TicketLines t={t} /></div>}
      <div className="rep-boxes">
        <Choose name="What Happened" full options={(credit ? ['payment'] as const : ['payment', 'refund', 'void'] as const).map((k) => ({ value: k, label: FIX_NAMES[k] }))} value={what} error={tried ? errors.what : null} onChange={setWhat} />
        {what === 'payment' && <Choose name="Really Paid By" full options={(ways.length > 3 && !paidWith ? [{ value: '' as PaidWith, label: '–' }] : []).concat(ways.map((w) => ({ value: w, label: w })))} value={paidWith} error={tried ? errors.paidWith : null} onChange={(w) => setPaidWith(w || null)} />}
        {what === 'payment' && paidWith === 'Customer' && <Field box={{ name: 'Customer', kind: 'text', full: true, names: Object.keys(CUSTOMERS) }} value={customer} error={tried ? errors.customer : null} onChange={setCustomer} />}
        {what === 'void' && t.lines.length > 1 && (
          <div className="rep-field is-full"><span className="rep-field__name">Lines</span>
            {t.lines.map((l, i) => { const on = !lines.length || lines.includes(i); return <Tick key={i} on={on} onChange={(yes) => { const all = lines.length ? lines : t.lines.map((_, j) => j), next = yes ? [...all, i] : all.filter((j) => j !== i); if (next.length) setLines(next.length === t.lines.length ? [] : next.sort()); }}><span>{l.qty > 1 ? `${l.qty} ${l.name}` : l.name}</span><span>{money(l.amount)}</span></Tick>; })}
          </div>
        )}
        <Field box={{ name: 'Why', kind: 'note', full: true }} value={why} error={tried ? errors.why : null} onChange={setWhy} />
      </div>
      {what === 'void' && now && <Under rows={[['Comes Off', money(voided(t, now).amount)]]} />}
      {what === 'refund' && <Under rows={[['Paid Out', money(t.total)]]} />}
    </Form>
  );
}

function ChargeView({ id }: { id: string }) {
  const r = useReport(), d = r.day, c = d.chargeList.find((x) => x.id === keyOf(id));
  if (!c) return null;
  const list = ticketsOf(d, c);
  return (
    <Open id={id} amount={dollars(chargeSum(c))} about={c.state === 'unassigned' ? 'Not assigned' : c.customer && c.customer !== c.account ? `Rung as ${c.account}` : undefined}>
      {list.length === 1 ? <><TicketLines t={list[0]} /><Words rows={facts(list[0])} /></> : <TicketTable list={list} />}
    </Open>
  );
}
/** Everything one customer charged, whatever name the register rang it to. */
function CustomerView({ id }: { id: string }) {
  const { day: d } = useReport(), mine = chargesOf(d, keyOf(id)), list = mine.flatMap((c) => ticketsOf(d, c)).sort((a, b) => b.time - a.time);
  return <Open id={id} amount={dollars(cents(mine.reduce((n, c) => n + chargeSum(c), 0)))} about={countOf(list.length, 'receipt')}><TicketTable list={list} /></Open>;
}
const chargesOf = (d: Day, name: string): Charge[] => d.chargeList.filter((c) => c.state === 'assigned' && (c.customer ?? c.account) === name);
/** One box: whose charge it is. The register's name is remembered for next time. */
function ChargeForm({ id }: { id: string }) {
  const r = useReport(), d = r.day, c = d.chargeList.find((x) => x.id === keyOf(id))!, list = ticketsOf(d, c);
  const [name, setName] = useState(c.customer ?? ''), [tried, setTried] = useState(false);
  const error = !name.trim() ? 'Needed' : name.trim() in CUSTOMERS ? null : 'No customer by that name';
  const save = () => {
    setTried(true);
    if (error) return false;
    if (name.trim() === c.customer) r.endEdit();
    else r.save(`${c.account} assigned to ${name.trim()}`, (x) => ({ ...x, chargeList: x.chargeList.map((y) => (y.id === c.id ? { ...y, customer: name.trim(), state: 'assigned' } : y)) }), { reopen: false, path: r.path.length > 1 ? r.path.slice(0, -1) : undefined });
    return true;
  };
  return (
    <Form title={c.state === 'unassigned' ? `Assign ${c.account}` : `Edit ${c.customer ?? c.account}`} amount={dollars(chargeSum(c))} about={list.length === 1 ? `${clock(list[0].time)}, Register ${list[0].register}, ${list[0].cashier}` : undefined} dirty={name !== (c.customer ?? '')} onSave={save} reopens={false}>
      <div className="rep-table-gap">{list.length === 1 ? <TicketLines t={list[0]} /> : <TicketTable list={list} />}</div>
      <div className="rep-boxes"><Field autoFocus box={{ name: 'Customer', kind: 'text', full: true, names: Object.keys(CUSTOMERS) }} value={name} error={tried ? error : null} onChange={setName} /></div>
    </Form>
  );
}

/* Sales Details: the lines and the Store Close do not meet */

const gaps = (d: Day) => {
  const s = sums(d), lines = cents(d.departments.reduce((n, x) => n + x.sales, 0));
  return [
    ...(d.merchandiseOff ? [{ name: 'Merchandise', lines, close: cents(lines + d.merchandiseOff) }] : []),
    ...(s.salesOff ? [{ name: 'Store Sales', lines: cents((d.figures.storeSales.value ?? 0) - s.salesOff), close: d.figures.storeSales.value! }] : []),
  ];
};
function Gaps() {
  const r = useReport(), d = r.day;
  return (
    <div className="rep-stack rep-table-gap">
      <Table cols={[{ head: '' }, { head: 'Lines', num: true, width: 88 }, { head: d.closeAt ? 'Store Close' : 'Typed', num: true, width: 100 }, { head: 'Difference', num: true, width: 88 }]} rows={gaps(d).map((g) => ({ key: g.name, cells: [g.name, money(g.lines), money(g.close), money(cents(g.close - g.lines))] }))} />
      {d.unlisted.length > 0 && <Unlisted title="Payouts Not on the Report" />}
    </div>
  );
}
/** What the Store Close says was paid out and the report does not have. */
export function Unlisted({ title }: { title?: string }) {
  const r = useReport(), d = r.day;
  const add = (x: { name: string; amount: number }) => r.save(`${x.name} added, ${money(x.amount)}`, (y) => putPayment({ ...y, unlisted: y.unlisted.filter((z) => z !== x) }, { id: `u${Date.now().toString(36)}`, kind: 'vendor', name: x.name, by: 'Cash', amount: x.amount, confirmed: true, from: 'register' }), { reopen: false, stay: true });
  return <Table title={title} cols={[{ head: '' }, { head: '', num: true, width: 88 }, { head: '', num: true, width: 64 }]} rows={d.unlisted.map((x) => ({ key: x.name, cells: [x.name, money(x.amount), r.viewOnly ? '' : <Key key="a" onClick={() => add(x)}>Add</Key>] }))} />;
}
function DetailsView({ id }: { id: string }) {
  const { day: d } = useReport();
  return <Open id={id} about={d.salesReviewed ? 'Differences reviewed' : undefined}><Gaps />{d.note && <NoteText title="Day's Note">{d.note}</NoteText>}</Open>;
}
function DetailsForm() {
  const r = useReport(), d = r.day;
  const [ok, setOk] = useState(d.salesReviewed), [note, setNote] = useState(d.note), [tried, setTried] = useState(false);
  const dirty = ok !== d.salesReviewed || note !== d.note;
  const save = () => {
    setTried(true);
    if (!ok || !note.trim()) return false;
    if (dirty) r.save('Sales Details reviewed', (x) => ({ ...x, salesReviewed: true, note: note.trim() })); else r.endEdit();
    return true;
  };
  return (
    <Form title="Sales Details" dirty={dirty} onSave={save}>
      <Gaps />
      <div className="rep-boxes">
        <div className={`rep-field is-full${tried && !ok ? ' is-wrong' : ''}`}><Tick on={ok} onChange={setOk}><span>Differences Reviewed</span></Tick>{tried && !ok && <em role="alert">Needed</em>}</div>
        <Field box={{ name: "Day's Note", kind: 'note', full: true }} value={note} error={tried && !note.trim() ? 'Needed' : null} onChange={setNote} />
      </div>
    </Form>
  );
}

export const fixOpeners: Openers = {
  ticket: { title: (_, k) => `Ticket ${k}`, View: TicketView, Form: TicketForm, fixed: (d, k) => { const t = ticketOf(d, k); return !t || t.kind === 'void' || (t.kind === 'refund' && !chargeOf(d, t)); }, empty: (d, k) => { const t = ticketOf(d, k); return !!t && !d.fixes[k] && chargeOf(d, t)?.state === 'unverified'; } },
  charge: { title: (d, k) => { const c = d.chargeList.find((x) => x.id === k); return c?.customer ?? c?.account ?? ''; }, View: ChargeView, Form: ChargeForm, fixed: (d, k) => { const c = d.chargeList.find((x) => x.id === k); return !c || (c.state !== 'unassigned' && !c.customer); }, empty: (d, k) => d.chargeList.find((x) => x.id === k)?.state === 'unassigned' },
  details: { title: () => 'Sales Details', View: DetailsView, Form: DetailsForm, fixed: (d) => !salesOff(d), empty: offWaits },
  customer: { title: (_, k) => k, View: CustomerView },
};
