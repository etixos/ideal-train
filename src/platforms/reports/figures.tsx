import { useState, type ReactNode } from 'react';
import { BoxForm, Chk, Facts, Field, Form, Key, NoteText, Open, Sides, Table, Words, asNumber, typed, wrong, type Box } from './parts';
import { FIELD_NAMES, cents, chargeSum, countOf, dollars, gradeSales, live, missing, money, offName, REQUIRED, MONEY_IN, setDepartment, setFigure, setGrade, storeSalesParts, sums, type Charge, type Day, type Field as FieldKey, type Fix } from './model';
import { FIX_NAMES, chargeOf, ticketOf, voided } from './fixes';
import { keyOf, resolve, useReport, type Openers } from './state';
import { clock, itemsSold, ticketsFor, type Ticket } from './tickets';

/* Every sales, fuel, lottery, tax and revenue figure: what each opens to, and the one way each is edited. */

const useOpen = () => {
  const r = useReport();
  const id = resolve(r.day, r.path[r.path.length - 1]);
  return { r, d: r.day, s: sums(r.day), k: keyOf(id) };
};
const total = (list: number[]) => cents(list.reduce((n, x) => n + x, 0));
/** The row that makes the lines behind a changed figure still add up to it. */
const BALANCE = 'Store Close Difference';

/* Tickets */

export function TicketTable({ list, title }: { list: Ticket[]; title?: string }) {
  const { into, day } = useReport();
  return (
    <Table
      title={title}
      cols={[{ head: 'Time', width: 80 }, { head: 'Sold' }, { head: 'Paid By', width: 120 }, { head: 'Amount', num: true, width: 96 }]}
      rows={list.map((t) => ({ key: String(t.no), open: () => into(`ticket:${t.no}`), cells: [clock(t.time), <span key="s" className="rep-cut">{sold(t)}</span>, day.fixes[t.no] ? <span key="p" className="rep-quiet">Edited</span> : paidBy(t), money(t.total)], struck: t.kind === 'void' }))}
    />
  );
}
export const sold = (t: Ticket) => t.lines.map((l) => (l.qty > 1 ? `${l.qty} ${l.name}` : l.name)).join(', ');
export const paidBy = (t: Ticket) => (t.paid === 'Card' ? t.card! : t.paid);

/** The lists of tickets a line, a figure or the Register tab can open, by name. */
export const TICKET_LISTS: Record<string, { name: string; pick: (t: Ticket) => boolean }> = {
  all: { name: 'Tickets', pick: (t) => t.kind === 'sale' },
  voids: { name: 'Voids', pick: (t) => t.kind === 'void' },
  refunds: { name: 'Cash Refunds', pick: (t) => t.kind === 'refund' && t.paid === 'Cash' },
  cardRefunds: { name: 'Card Sales Refunded in Cash', pick: (t) => t.kind === 'refund' && !!t.wasCard },
  unknown: { name: 'Unknown Items', pick: (t) => t.kind === 'sale' && t.lines.some((l) => l.rung === 'unknown') },
  typed: { name: 'Typed Prices', pick: (t) => t.kind === 'sale' && t.lines.some((l) => l.rung === 'typed') },
  fuelDiscounts: { name: 'Fuel Discounts', pick: (t) => t.kind === 'sale' && t.lines.some((l) => l.discount) },
};
export const hourName = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;
export function ticketList(d: Day, key: string): { name: string; list: Ticket[] } {
  const known = TICKET_LISTS[key];
  if (known) return { name: known.name, list: ticketsFor(d).filter(known.pick) };
  const [by, what] = key.split('=');
  const pick = (t: Ticket) => t.kind === 'sale' && (by === 'card' ? t.card === what : by === 'register' ? String(t.register) === what : by === 'cashier' ? t.cashier === what : by === 'cash' ? t.paid === 'Cash' && t.cashier === what : by === 'account' ? t.account === what : by === 'where' ? t.where === what : by === 'fuel' ? t.lines.some((l) => l.grade) && t.paid === what : by === 'hour' ? Math.floor(t.time / 60) === Number(what) && t.where !== 'Prepaid' : false);
  return { name: by === 'register' ? `Register ${what}` : by === 'where' && what !== 'Prepaid' ? `Paid ${what}` : by === 'fuel' ? `Fuel, ${what}` : by === 'cash' ? `${what}, Cash` : by === 'hour' ? hourName(Number(what)) : what, list: ticketsFor(d).filter(pick) };
}
function TicketsView({ id }: { id: string }) {
  const { d, k } = useOpen();
  const { list } = ticketList(d, k);
  return (
    <Open id={id} amount={ticketsFor(d).length ? dollars(total(list.map((t) => t.total))) : '–'} about={list.length ? countOf(list.length, 'ticket') : undefined}>
      {list.length > 0 && <TicketTable list={list} />}
    </Open>
  );
}
export function TicketLines({ t }: { t: Ticket }) {
  return (
    <Table
      cols={[{ head: 'Item' }, { head: 'Qty', num: true, width: 96, mono: t.lines.some((l) => l.gallons) }, { head: 'Amount', num: true, width: 96 }]}
      rows={[
        ...t.lines.map((l, i) => ({ key: String(i), cells: [l.name, l.gallons !== undefined ? `${money(l.gallons)} GAL` : l.qty, money(l.discount ? cents(l.amount + l.discount) : l.amount)] })),
        ...t.lines.filter((l) => l.discount).map((l) => ({ key: 'off', cells: ['Discount', '', money(-l.discount!)] })),
        ...(t.tax ? [{ key: 'tax', cells: ['Tax', '', money(t.tax)] }] : []),
      ]}
    />
  );
}
export const facts = (t: Ticket) => [{ name: 'Paid By', value: t.paid === 'Card' ? t.card : t.paid === 'Account' ? t.account : 'Cash' }, ...(t.kind === 'void' ? [{ name: 'State', value: 'Void' }] : t.kind === 'refund' ? [{ name: 'State', value: 'Refund' }, ...(t.wasCard ? [{ name: 'Sale Paid By', value: 'Card' }] : [])] : [])];
/** What was put right on a ticket, in words. */
export const fixRows = (t: Ticket, f: Fix) => [
  { name: 'What Happened', value: FIX_NAMES[f.what] },
  ...(f.paidWith ? [{ name: 'Really Paid By', value: f.paidWith === 'Customer' ? f.customer : f.paidWith }] : []),
  ...(f.what === 'void' ? [{ name: 'Came Off', value: money(voided(t, f).amount) }] : []),
  ...(f.why ? [{ name: 'Why', value: f.why }] : []),
];
export function TicketView({ id }: { id: string }) {
  const { r, d, k } = useOpen();
  const t = ticketOf(d, k), fix = d.fixes[k];
  if (!t) return null;
  const whose = chargeOf(d, t)?.customer;
  return (
    <Open id={id} amount={dollars(t.total)} about={`${clock(t.time)}, Register ${t.register}, ${t.cashier}`} look={<><Key onClick={() => r.into(`page:receipt|${k}`)}>Print</Key><Key onClick={() => r.into(`page:journal|${k}`)}>Open in Journal</Key></>}>
      <TicketLines t={t} />
      <Words rows={[...facts(t), ...(whose && whose !== t.account && !fix?.customer ? [{ name: 'Customer', value: whose }] : [])]} />
      {fix && <Words title="Edited" rows={fixRows(t, fix)} />}
    </Open>
  );
}

/* Merchandise */

const closeWords = (c: { sales: number; items: number }) => `${money(c.sales)}, ${countOf(c.items, 'item')}`;
function DepartmentView({ id }: { id: string }) {
  const { r, d, k } = useOpen();
  const x = d.departments.find((n) => n.name === k);
  if (!x) return null;
  const list = x.close ? itemsSold(x.name, x.close.sales) : [];
  const off = cents(x.sales - (x.close?.sales ?? x.sales)), items = x.items - (x.close?.items ?? x.items);
  return (
    <Open id={id} amount={dollars(x.sales)} about={countOf(x.items, 'item')} printed={x.close && (off || items) ? closeWords(x.close) : null}>
      <Table
        cols={[{ head: 'Item' }, { head: 'Qty', num: true, width: 64 }, { head: 'Sales', num: true, width: 96 }]}
        rows={[
          ...list.map((i) => ({ key: i.name, open: () => r.into(`item:${k}|${i.name}`), cells: [i.name, i.qty, money(i.sales)] })),
          ...(off || items ? [{ key: 'off', cells: [BALANCE, items ? money(items, 0) : '', money(off)] }] : []),
        ]}
      />
    </Open>
  );
}
function DepartmentForm() {
  const { r, d, k } = useOpen();
  const x = d.departments.find((n) => n.name === k)!;
  return (
    <BoxForm
      title={`Edit ${k}`}
      boxes={[{ key: 'sales', name: 'Sales', kind: 'money', value: typed(x.sales) }, { key: 'items', name: 'Items Sold', kind: 'whole', value: String(x.items) }]}
      storeClose={x.close && closeWords(x.close)}
      onSave={(v) => { const n = asNumber(v.sales)!, items = asNumber(v.items)!; r.save([n !== x.sales && changed(k, x.sales, n), items !== x.items && `${k} items, ${x.items} to ${items}`].filter(Boolean).join('; '), (day) => setDepartment(day, k, n, items)); }}
    />
  );
}
const changed = (name: string, was: number | null, is: number) => (was === null ? `${name}, ${money(is)}` : `${name}, ${money(was)} to ${money(is)}`);

function ItemView({ id }: { id: string }) {
  const { d, k } = useOpen();
  const [dept, name] = k.split('|');
  const list = ticketsFor(d).filter((t) => t.kind === 'sale' && t.lines.some((l) => l.dept === dept && l.name === name));
  const { into } = useReport();
  const mine = (t: Ticket) => t.lines.filter((l) => l.dept === dept && l.name === name);
  return (
    <Open id={id} title={name} amount={dollars(total(list.flatMap((t) => mine(t).map((l) => l.amount))))} about={`${countOf(list.flatMap(mine).reduce((n, l) => n + l.qty, 0), 'item')} on ${countOf(list.length, 'ticket')}`}>
      <Table
        cols={[{ head: 'Time', width: 80 }, { head: 'Paid By' }, { head: 'Qty', num: true, width: 64 }, { head: 'Sales', num: true, width: 96 }]}
        rows={list.map((t) => ({ key: String(t.no), open: () => into(`ticket:${t.no}`), cells: [clock(t.time), paidBy(t), mine(t).reduce((n, l) => n + l.qty, 0), money(total(mine(t).map((l) => l.amount)))] }))}
      />
    </Open>
  );
}

function MerchandiseTotal({ id }: { id: string }) {
  const { r, d, s } = useOpen();
  const items = d.departments.reduce((n, x) => n + x.items, 0);
  return (
    <Open id={id} amount={dollars(s.merchandise)} about={items ? countOf(items, 'item') : undefined}>
      {d.departments.length ? (
        <Table
          cols={[{ head: 'Department' }, { head: 'Items Sold', num: true, width: 96 }, { head: 'Sales', num: true, width: 96 }]}
          rows={[
            ...[...d.departments].sort((a, b) => b.sales - a.sales).map((x) => ({ key: x.name, open: () => r.into(`dept:${x.name}`), cells: [x.name, x.items.toLocaleString('en-US'), money(x.sales)] })),
            ...(d.merchandiseOff ? [{ key: 'off', open: () => r.into('details:day'), cells: [offName(d), '', money(d.merchandiseOff)] }] : []),
          ]}
        />
      ) : (
        <Facts rows={[{ name: 'Non-Fuel Sales', value: money(d.figures.nonFuel.value) }, { name: FIELD_NAMES.otherDiscounts, value: money(d.figures.otherDiscounts.value) }, { name: 'Lottery Payouts', value: money(d.figures.payouts.value) }, { name: 'Lottery Sales', value: money(s.lottery === null ? null : -s.lottery) }]} />
      )}
    </Open>
  );
}

/* Fuel */

const average = (sales: number, gallons: number) => (gallons ? money(sales / gallons, 3) : '–');
const gradeWords = (c: { gallons: number; gross: number }) => `${money(c.gallons)} GAL, ${money(c.gross)}`;
function GradeView({ id }: { id: string }) {
  const { r, d, k } = useOpen();
  const g = d.grades.find((x) => x.name === k);
  if (!g) return null;
  const list = ticketsFor(d).filter((t) => t.kind === 'sale' && t.lines.some((l) => l.grade === k));
  const line = (t: Ticket) => t.lines.find((l) => l.grade === k)!;
  const offGallons = cents(g.gallons - total(list.map((t) => line(t).gallons ?? 0))), offSales = cents(gradeSales(g) - total(list.map((t) => line(t).amount)));
  const moved = g.close && (g.close.gallons !== g.gallons || g.close.gross !== g.gross);
  return (
    <Open id={id} amount={dollars(gradeSales(g))} about={`${money(g.gallons)} GAL`} printed={moved ? gradeWords(g.close!) : null}>
      <Facts rows={[
        { name: 'Sales Before Discounts', value: money(g.gross) }, { name: 'Discounts', value: money(g.discount ? -g.discount : 0) }, { name: 'Average Price', value: average(gradeSales(g), g.gallons) },
      ]} />
      <Table
        cols={[{ head: 'Time', width: 80 }, { head: 'Where' }, { head: 'Gallons', num: true, width: 80, mono: true }, { head: 'Sales', num: true, width: 96 }]}
        rows={[
          ...list.map((t) => ({ key: String(t.no), open: () => r.into(`ticket:${t.no}`), cells: [clock(t.time), t.where ?? '', money(line(t).gallons), money(line(t).amount)] })),
          ...(offGallons || offSales ? [{ key: 'off', cells: ['', BALANCE, money(offGallons), money(offSales)] }] : []),
        ]}
      />
    </Open>
  );
}
function GradeForm() {
  const { r, d, k } = useOpen();
  const g = d.grades.find((x) => x.name === k)!;
  return (
    <BoxForm
      title={`Edit ${k}`}
      boxes={[{ key: 'gallons', name: 'Gallons', kind: 'gallons', value: typed(g.gallons) }, { key: 'gross', name: 'Sales Before Discounts', kind: 'money', value: typed(g.gross), check: (v) => ((asNumber(v) ?? g.discount) < g.discount ? `Less than its ${money(g.discount)} discounts` : null) }]}
      storeClose={g.close && gradeWords(g.close)}
      onSave={(v) => { const gallons = asNumber(v.gallons)!, gross = asNumber(v.gross)!; r.save([g.gross !== gross && changed(k, g.gross, gross), g.gallons !== gallons && `${k} gallons, ${money(g.gallons)} to ${money(gallons)}`].filter(Boolean).join('; '), (day) => setGrade(day, k, gallons, gross)); }}
    />
  );
}
function FuelTotal({ id }: { id: string }) {
  const { r, d, s } = useOpen();
  return (
    <Open id={id} amount={dollars(s.fuel)} about={s.gallons === null ? undefined : `${money(s.gallons)} GAL`}>
      {d.grades.length ? (
        <Table
          cols={[{ head: 'Grade' }, { head: 'Gallons', num: true, width: 88, mono: true }, { head: 'Average', num: true, width: 72 }, { head: 'Discounts', num: true, width: 88 }, { head: 'Sales', num: true, width: 96 }]}
          rows={d.grades.map((g) => ({ key: g.name, open: () => r.into(`grade:${g.name}`), cells: [g.name, money(g.gallons), average(gradeSales(g), g.gallons), money(g.discount ? -g.discount : 0), money(gradeSales(g))] }))}
        />
      ) : (
        <Facts rows={[{ name: 'Fuel Sales', value: money(d.figures.fuelSales.value) }, { name: 'Fuel Discounts', value: money(d.figures.fuelDiscounts.value) }]} />
      )}
    </Open>
  );
}

/* One figure: lottery, tax, network, payouts, adjustments */

/** What the Store Close printed for a figure, said the way its box says it, once the figure is not that any more. */
const printedFor = (d: Day, k: FieldKey) => { const f = d.figures[k]; return f.close !== null && f.close !== f.value ? money(up(f.close, minus(k) ? -1 : 1)) : null; };
function FigureView({ id }: { id: string }) {
  const { r, d, k } = useOpen();
  const f = d.figures[k as FieldKey];
  const printed = printedFor(d, k as FieldKey);
  if (k === 'tax') return <TaxView id={id} />;
  if (k === 'network') {
    const cards = ticketsFor(d).filter((t) => t.kind === 'sale' && t.paid === 'Card');
    const kinds = [...new Set(cards.map((t) => t.card!))].map((c) => ({ c, list: cards.filter((t) => t.card === c) })).sort((a, b) => total(b.list.map((t) => t.total)) - total(a.list.map((t) => t.total)));
    const off = cents((f.value ?? 0) - total(cards.map((t) => t.total)));
    return (
      <Open id={id} amount={dollars(f.value)} printed={printed}>
        {cards.length > 0 && <Table cols={[{ head: 'Card' }, { head: 'Tickets', num: true, width: 88 }, { head: 'Amount', num: true, width: 96 }]} rows={[...kinds.map(({ c, list }) => ({ key: c, open: () => r.into(`tickets:card=${c}`), cells: [c, list.length, money(total(list.map((t) => t.total)))] })), ...(off ? [{ key: 'off', cells: [BALANCE, '', money(off)] }] : [])]} />}
      </Open>
    );
  }
  if (k === 'charges') return <ChargesView id={id} />;
  if (k === 'draw' || k === 'scratch') {
    const list = ticketsFor(d).filter((t) => t.kind === 'sale' && t.lines.some((l) => l.lottery === k));
    return (
      <Open id={id} amount={dollars(f.value)} about={list.length ? countOf(list.length, 'ticket') : undefined} printed={printed}>
        {k === 'draw' && d.lotto && <Facts title="Lotto Report" rows={[{ name: 'Draw Sales', value: money(cents(d.lotto.drawSales - d.lotto.drawCredits)) }, { name: 'Off', value: money(cents(d.lotto.drawSales - d.lotto.drawCredits - (f.value ?? 0))) }]} />}
        {list.length > 0 && <TicketTable list={list} />}
      </Open>
    );
  }
  return (
    <Open id={id} amount={dollars(minus(k as FieldKey) && f.value !== null ? cents(-f.value) : f.value)} printed={printed}>
      {k === 'payouts' && d.lotto && <Facts title="Lotto Report" rows={[{ name: 'Draw Payouts', value: money(d.lotto.drawPayouts) }, { name: 'Scratch Payouts', value: money(d.lotto.scratchPayouts) }, { name: 'Off', value: money(cents(d.lotto.drawPayouts + d.lotto.scratchPayouts - (f.value ?? 0))) }]} />}
      {k === 'settlement' && d.note && <NoteText title="Day's Note">{d.note}</NoteText>}
    </Open>
  );
}
function TaxView({ id }: { id: string }) {
  const { d, s } = useOpen();
  const f = d.figures.tax, off = f.close === null ? 0 : cents((f.value ?? 0) - f.close);
  const lines = ticketsFor(d).filter((t) => t.kind === 'sale').flatMap((t) => t.lines).filter((l) => l.dept);
  const untaxed = total(lines.filter((l) => l.dept === 'Grocery').map((l) => l.amount)), taxed = total(lines.filter((l) => l.dept !== 'Grocery').map((l) => l.amount));
  return (
    <Open id={id} amount={dollars(s.tax)} printed={printedFor(d, 'tax')}>
      {d.singlesTax > 0 && <Facts rows={[{ name: 'Tax', value: money(cents((f.close ?? 0) - d.singlesTax)) }, { name: 'Singles Tax', value: money(d.singlesTax) }, ...(off ? [{ name: BALANCE, value: money(off) }] : [])]} />}
      {lines.length > 0 && <Facts title="Sales" rows={[{ name: 'Taxed', value: money(taxed) }, { name: 'Untaxed', value: money(untaxed) }, { name: 'Exempt', value: money(0) }]} />}
    </Open>
  );
}
function ChargesView({ id }: { id: string }) {
  const { r, d } = useOpen();
  const list = d.chargeList.filter((c) => c.state !== 'settled'), settled = d.chargeList.filter((c) => c.state === 'settled');
  // A typed day has the figure and no receipts behind it: nothing to weigh it against.
  const off = d.closeAt ? cents((d.figures.charges.value ?? 0) - total(list.map(chargeSum))) : 0;
  // A customer stands once, however many names the register rang.
  const lines = list.reduce<{ name: string; words: string; list: Charge[] }[]>((all, c) => {
    const name = c.customer ?? c.account, words = c.state === 'unassigned' ? 'Not assigned' : c.state === 'unverified' ? 'Not verified' : '', mine = words ? undefined : all.find((x) => x.name === name && !x.words);
    if (mine) mine.list.push(c); else all.push({ name, words, list: [c] });
    return all;
  }, []);
  const cols = [{ head: 'Account' }, { head: '', width: 104 }, { head: 'Receipts', num: true, width: 80 }, { head: 'Amount', num: true, width: 96 }];
  return (
    <Open id={id} amount={dollars(d.figures.charges.value)} printed={printedFor(d, 'charges')}>
      {(lines.length > 0 || off !== 0) && <Table cols={cols} rows={[
        ...lines.map((x) => ({ key: x.list[0].id, open: () => r.into(x.list.length > 1 ? `customer:${x.name}` : `charge:${x.list[0].id}`), cells: [x.name, <span key="w" className="rep-quiet">{x.words}</span>, x.list.reduce((n, c) => n + c.receipts.length, 0), money(total(x.list.map(chargeSum)))] })),
        ...(off ? [{ key: 'off', cells: [BALANCE, '', '', money(off)] }] : []),
      ]} />}
      {settled.length > 0 && <Table title="Settled" cols={cols.map((c) => ({ ...c, head: '' }))} rows={settled.map((c) => ({ key: c.id, open: () => r.into(`charge:${c.id}`), cells: [c.customer ?? c.account, '', c.receipts.length, money(chargeSum(c))] }))} />}
    </Open>
  );
}
const SIGNED: FieldKey[] = ['rounding', 'loyalty', 'settlement'];
/** Two taxes on the page: what opens and what is edited is their total. */
const figureName = (d: Day, k: FieldKey) => (k === 'tax' && d.singlesTax ? 'Total Tax' : FIELD_NAMES[k]);
const up = (n: number | null, by: number) => (n === null ? null : cents(n * by));
function FigureForm() {
  const { r, d, k } = useOpen();
  const key = k as FieldKey, off = minus(key) ? -1 : 1, f = { value: up(d.figures[key].value, off), close: up(d.figures[key].close, off) };
  const box: Box = { key: 'n', name: key === 'tax' || key === 'storeSales' ? figureName(d, key) : 'Amount', kind: SIGNED.includes(key) ? 'signed' : 'money', value: typed(f.value), full: true };
  const note: Box = { key: 'note', name: "Day's Note", kind: 'note', value: d.note, full: true, check: (v, all) => ((asNumber(all.n) ?? 0) !== 0 && !v.trim() ? 'Needed' : null) };
  return (
    <BoxForm
      title={`Edit ${figureName(d, key)}`} boxes={key === 'settlement' ? [box, note] : [box]} storeClose={f.close === null ? null : money(f.close)}
      onSave={(v) => { const n = asNumber(v.n)!; r.save(n === f.value ? "Day's Note" : changed(figureName(d, key), f.value, n), (day) => ({ ...setFigure(day, key, n * off), ...(key === 'settlement' ? { note: v.note.trim() } : {}) })); }}
    />
  );
}
function LotteryTotal({ id }: { id: string }) {
  const { r, d, s } = useOpen();
  const report = d.lotto ? cents(d.lotto.drawSales - d.lotto.drawCredits) : null;
  const off = report === null ? null : cents(report - (d.figures.draw.value ?? 0));
  return (
    <Open id={id} amount={dollars(s.lottery)}>
      <Table cols={[{ head: 'Lottery' }, { head: 'Register', num: true, width: 96 }, { head: 'Report', num: true, width: 96 }, { head: 'Off', num: true, width: 80 }]} rows={[
        { key: 'd', open: () => r.into('fig:draw'), cells: ['Draw Games', money(d.figures.draw.value), money(report), money(off)] },
        { key: 's', open: () => r.into('fig:scratch'), cells: ['Scratch Offs', money(d.figures.scratch.value), '', ''] },
      ]} />
    </Open>
  );
}

/* Totals */

function SalesTotal({ id }: { id: string }) {
  const { r, d, s } = useOpen();
  const list = ticketsFor(d).filter((t) => t.kind === 'sale');
  const by = (pick: (t: Ticket) => string) => [...new Set(list.map(pick))].sort().map((n) => ({ n, l: list.filter((t) => pick(t) === n) }));
  const off = cents((s.sales ?? 0) - total(list.map((t) => t.total)));
  const cols = (head: string) => [{ head }, { head: 'Tickets', num: true, width: 72 }, { head: 'Sales', num: true, width: 96 }];
  const rest = off ? [{ key: 'off', cells: ['Not on a Ticket', '', money(off)] }] : [];
  if (!list.length) return <Open id={id} amount={dollars(s.sales)}><Facts rows={[{ name: 'Store Sales', value: money(d.figures.storeSales.value) }, { name: 'Lottery Payouts', value: money(d.figures.payouts.value) }]} /></Open>;
  return (
    <Open id={id} amount={dollars(s.sales)} about={countOf(list.length, 'ticket')}>
      <Table cols={cols('Register')} rows={[...by((t) => String(t.register)).map(({ n, l }) => ({ key: n, open: () => r.into(`tickets:register=${n}`), cells: [`Register ${n}`, l.length, money(total(l.map((t) => t.total)))] })), ...rest]} />
      <Table cols={cols('Cashier')} rows={[...by((t) => t.cashier).map(({ n, l }) => ({ key: n, open: () => r.into(`tickets:cashier=${n}`), cells: [n, l.length, money(total(l.map((t) => t.total)))] })), ...rest]} />
      <TicketTable title="Largest Sales" list={[...list].sort((a, b) => b.total - a.total).slice(0, 10)} />
    </Open>
  );
}
/** A numbers-only day: the boxes behind Merchandise, Fuel and Total Sales. */
function PartsForm() {
  const { r, d, k } = useOpen();
  const keys: FieldKey[] = k === 'fuel' ? ['fuelSales', 'fuelDiscounts'] : k === 'merchandise' ? ['nonFuel', 'otherDiscounts'] : ['storeSales'];
  const off = (f: FieldKey) => f === 'fuelDiscounts' || f === 'otherDiscounts';
  return (
    <BoxForm
      title={k === 'fuel' ? 'Edit Fuel' : k === 'merchandise' ? 'Edit Merchandise' : 'Edit Store Sales'}
      boxes={keys.map((f) => ({ key: f, name: FIELD_NAMES[f], kind: 'money', value: typed(Math.abs(d.figures[f].value ?? 0)), full: keys.length === 1 }))}
      onSave={(v) => {
        const moved = keys.filter((f) => asNumber(v[f]) !== Math.abs(d.figures[f].value ?? 0));
        r.save(moved.map((f) => changed(FIELD_NAMES[f], Math.abs(d.figures[f].value ?? 0), asNumber(v[f])!)).join('; ') || FIELD_NAMES[keys[0]], (day) => moved.reduce((x, f) => setFigure(x, f, asNumber(v[f])! * (off(f) ? -1 : 1)), day));
      }}
    />
  );
}

/* The groups on the right */

const OUT_NAMES: Record<string, string> = { vendor: 'Vendor Payouts', expense: 'Store Expenses', payroll: 'Payroll', loan: 'Loans', atm: 'ATM Funding', other: 'Other' };
function GroupTotal({ id }: { id: string }) {
  const { r, d, s, k } = useOpen();
  const fig = (f: FieldKey) => ({ ref: `fig:${f}`, name: FIELD_NAMES[f], n: d.figures[f].value });
  const lines = k === 'takenIn'
    ? [{ ref: 'dep:sales', name: 'Sales Cash' as ReactNode, n: s.salesCash }, ...d.payments.filter((p) => p.kind === 'storeCheck' && !p.error).map((p) => ({ ref: `pay:${p.id}`, name: <span key="n" className="rep-named">{p.name}<Chk no={p.checkNo} /></span>, n: p.amount as number | null })), fig('network'), fig('charges')]
    : k === 'paidOut'
      ? [fig('payouts'), ...d.payments.filter((p) => OUT_NAMES[p.kind] && p.by === 'Cash' && !p.error).map((p) => ({ ref: `pay:${p.id}`, name: p.name, n: p.amount as number | null })), fig('driveOff')]
      : [fig('certificates'), fig('loyalty'), fig('rounding'), fig('settlement')];
  const n = k === 'takenIn' ? s.takenIn : k === 'paidOut' ? s.paidOut : s.adjustments;
  return <Open id={id} amount={dollars(n)}><Facts rows={lines.filter((l) => l.n !== 0).map((l) => ({ name: l.name, value: money(l.n), open: () => r.into(l.ref) }))} /></Open>;
}
function RevenueTotal({ id }: { id: string }) {
  const { r, d, s } = useOpen();
  const f = (k: FieldKey) => d.figures[k].value;
  // What is in the deposit and is no sale comes out of it: account payments, then a rebate, a repayment or other cash.
  const inside = live(d).filter((p) => p.by !== 'EFT' && MONEY_IN.includes(p.kind) && p.kind !== 'storeCheck');
  const accounts = total(inside.filter((p) => p.kind === 'account').map((p) => p.amount)), others = total(inside.filter((p) => p.kind !== 'account').map((p) => p.amount));
  return (
    <Open id={id} amount={dollars(s.revenue)}>
      <Facts rows={[
        { name: 'Deposit', value: money(s.deposit), open: () => r.into('total:deposit') },
        ...(accounts ? [{ name: 'Account Payments', value: money(-accounts), open: () => r.into('total:payments') }] : []),
        ...(others ? [{ name: 'Other Money In', value: money(-others) }] : []),
        ...(s.centsKept ? [{ name: 'Cents Retained', value: money(-s.centsKept) }] : []),
        { name: 'Cards and Charges', value: money(f('network') === null || f('charges') === null ? null : cents(f('network')! + f('charges')!)) },
        { name: 'Paid From the Drawer', value: money(s.paidOut), open: () => r.into('total:paidOut') },
        { name: 'Adjustments', value: money(s.adjustments), open: () => r.into('total:adjustments') },
      ]} />
    </Open>
  );
}

/* Numbers on a day with no Store Close */

const minus = (k: FieldKey) => k === 'fuelDiscounts' || k === 'otherDiscounts';
function NumbersView({ id }: { id: string }) {
  const { r, d } = useOpen();
  return <Open id={id} title="Numbers" about={missing(d).length ? `${missing(d).length} missing` : undefined}><Facts rows={REQUIRED.map((k) => ({ name: FIELD_NAMES[k], value: money(d.figures[k].value), open: !r.canEdit(`fig:${k}`) ? undefined : d.figures[k].value === null ? r.edit : () => r.into(`fig:${k}`, true) }))} /></Open>;
}
/** Pressed in the list above, a number opens its own box, and saving or cancelling comes back to the list. Here are only the missing ones, in the order the Store Close prints them. What is filled is kept; a blank stays missing; a zero counts. */
function NumbersForm() {
  const { r, d } = useOpen();
  const [keys] = useState(() => missing(d));
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(keys.map((k) => [k, ''])));
  const [tried, setTried] = useState(false);
  const box = (k: FieldKey): Box => ({ key: k, name: FIELD_NAMES[k], kind: k === 'rounding' ? 'signed' : 'money', value: '', optional: true });
  const errors = Object.fromEntries(keys.map((k) => [k, wrong(box(k), v[k], v)]));
  const n = (k: FieldKey) => { const t = asNumber(v[k] ?? ''); return t === null ? d.figures[k].value : minus(k) ? -Math.abs(t) : t; };
  const parts = storeSalesParts({ fuelSales: n('fuelSales'), fuelDiscounts: n('fuelDiscounts'), nonFuel: n('nonFuel'), otherDiscounts: n('otherDiscounts'), tax: n('tax') });
  const store = n('storeSales');
  const off = parts !== null && store !== null ? cents(store - parts) : 0;
  const dirty = keys.some((k) => v[k].trim());
  const save = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return false;
    if (!dirty) { r.endEdit(); return true; }
    const filled = keys.filter((k) => v[k].trim());
    r.save(filled.length === 1 ? changed(FIELD_NAMES[filled[0]], null, asNumber(v[filled[0]])!) : `${filled.length} numbers entered`, (day) => {
      const figures = { ...day.figures };
      filled.forEach((k) => { figures[k] = { ...figures[k], value: n(k) }; });
      // Store Sales is the sum of its parts once they are all in, unless he typed one.
      if (figures.storeSales.value === null && parts !== null) figures.storeSales = { ...figures.storeSales, value: parts };
      return { ...day, figures, salesReviewed: false };
    });
    return true;
  };
  const half = keys.length > 6 ? Math.ceil((keys.length + 1) / 2) + 1 : keys.length;
  const column = (list: FieldKey[], first: boolean) => (
    <div className="rep-numbers__column">
      {list.map((k, i) => <Field key={k} side box={box(k)} value={v[k]} autoFocus={first && i === 0} error={tried ? errors[k] : null} onChange={(x) => setV({ ...v, [k]: x })} />)}
    </div>
  );
  return (
    <Form title="Enter Numbers" wide dirty={dirty} onSave={save} beside={off ? <span className="rep-foot__sum">Parts {money(parts)}<b>Difference {money(off)}</b></span> : undefined}>
      <Sides>{column(keys.slice(0, half), true)}{half < keys.length && column(keys.slice(half), false)}</Sides>
    </Form>
  );
}

const TOTAL_NAMES: Record<string, string> = { merchandise: 'Merchandise', lottery: 'Lottery', fuel: 'Fuel', sales: 'Total Sales', takenIn: 'Taken In', paidOut: 'Paid From the Drawer', adjustments: 'Adjustments', revenue: 'Total Revenue' };
const TOTAL_VIEWS: Record<string, (p: { id: string }) => ReactNode> = { merchandise: MerchandiseTotal, lottery: LotteryTotal, fuel: FuelTotal, sales: SalesTotal, takenIn: GroupTotal, paidOut: GroupTotal, adjustments: GroupTotal, revenue: RevenueTotal };
/** Only a numbers-only day has boxes behind its totals; otherwise a total is its lines. */
const totalFixed = (d: Day, k: string) => d.departments.length > 0 || !['merchandise', 'fuel', 'sales'].includes(k);

/** `more` holds the other totals (Expenses, Deposit, Short / Over), kept with the money side of the day. */
export function figureOpeners(more: { names: Record<string, string | ((d: Day) => string)>; views: Record<string, (p: { id: string }) => ReactNode> }): Openers {
  const views = { ...TOTAL_VIEWS, ...more.views };
  const TotalView = ({ id }: { id: string }) => { const V = views[keyOf(id)]; return V ? <V id={id} /> : null; };
  return {
    dept: { title: (_, k) => k, View: DepartmentView, Form: DepartmentForm },
    item: { title: (_, k) => k.split('|')[1], View: ItemView },
    grade: { title: (_, k) => k, View: GradeView, Form: GradeForm },
    fig: { title: (d, k) => figureName(d, k as FieldKey), View: FigureView, Form: FigureForm },
    total: { title: (d, k) => { const n = more.names[k] ?? TOTAL_NAMES[k]; return typeof n === 'function' ? n(d) : n; }, View: TotalView, Form: PartsForm, fixed: totalFixed },
    numbers: { title: (d) => (missing(d).length ? 'Enter Numbers' : 'Numbers'), View: NumbersView, Form: NumbersForm, empty: (d) => missing(d).length > 0, fixed: (d) => missing(d).length === 0 },
    tickets: { title: (d, k) => ticketList(d, k).name, View: TicketsView },
  };
}
