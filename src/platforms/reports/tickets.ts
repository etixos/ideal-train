import type { Day } from './model';
import { cents, gradeSales } from './model';

/**
 * Made-up register tickets that add up to a sample day: every department, grade, lottery and tax figure, the cards and the
 * account charges come out to the cent. They are what the register rang, so they never move when a figure is edited.
 */

export interface TicketLine { name: string; dept?: string; grade?: string; gallons?: number; lottery?: 'draw' | 'scratch'; qty: number; amount: number; discount?: number; rung?: 'unknown' | 'typed' }
export interface Ticket {
  no: number;
  /** Minutes after midnight. */
  time: number;
  register: 1 | 2;
  cashier: string;
  where?: 'Outside' | 'Inside' | 'Prepaid';
  paid: 'Cash' | 'Card' | 'Account';
  card?: string;
  account?: string;
  lines: TicketLine[];
  tax: number;
  total: number;
  /** Voids and refunds are listed; they are not in the day's sales. An error is an account charge already settled, out of them too. */
  kind: 'sale' | 'void' | 'refund' | 'error';
  /** A sale paid by card whose money went back in cash. */
  wasCard?: boolean;
}

type Item = [name: string, price: number, share: number];
const ITEMS: Record<string, Item[]> = {
  Beer: [['Sample Lager 30pk', 27.99, 0.5], ['Sample Light 12pk', 12.99, 0.36], ['Sample Ale 6pk', 9.99, 0.12], ['Sample Single', 1.55, 0]],
  Tobacco: [['Sample Red Box', 8.49, 0.5], ['Sample Menthol Box', 8.99, 0.3], ['Sample Long Cut', 6.79, 0.15], ['Sample Papers', 2.19, 0]],
  Kitchen: [['Breakfast Taco', 2.99, 0.35], ['Burger Basket', 9.49, 0.4], ['Sausage Wrap', 4.49, 0.15], ['Fries', 2.79, 0]],
  Snacks: [['Sample Chips', 2.49, 0.4], ['Sample Jerky', 7.99, 0.3], ['Sample Candy Bar', 1.89, 0.2], ['Sample Gum', 1.59, 0]],
  Beverages: [['Sample Cola 20oz', 2.29, 0.4], ['Sample Energy Drink', 3.19, 0.35], ['Sample Water', 1.49, 0.15], ['Fountain Drink', 1.29, 0]],
  Grocery: [['Sample Milk Gallon', 4.59, 0.4], ['Sample Eggs', 3.99, 0.25], ['Sample Loaf', 3.29, 0.2], ['Sample Canned Goods', 1.79, 0]],
  Pizza: [['Whole Pizza', 14.99, 0.6], ['Pizza Slice', 3.49, 0]],
  Singles: [['Sample Tall Can', 2.49, 0.6], ['Sample Bottle', 1.99, 0]],
  'Automotive and Household': [['Sample Motor Oil', 7.99, 0.5], ['Sample Wiper Fluid', 4.49, 0.3], ['Sample Paper Towels', 2.99, 0]],
  Propane: [['Propane Exchange', 23.99, 0]],
  Wings: [['Wing Basket', 10.99, 0.7], ['Ranch Cup', 0.75, 0]],
  'Pizza Hunks': [['Pizza Hunk', 3.49, 0]],
  'Gift Certificates': [['Gift Certificate', 25, 0]],
  Wine: [['Sample Red Wine', 8.75, 0]],
  'Tokens Out': [['Game Token', 1, 0]],
};
const penny = (n: number) => Math.round(n * 100);
/** `total` cents in `n` near-even parts, to the cent. */
function split(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => base + (i < total - base * n ? 1 : 0));
}

export interface Sold { name: string; qty: number; sales: number }
/** The items behind a department's sales. */
export function itemsSold(dept: string, sales: number): Sold[] {
  const list = ITEMS[dept] ?? [[`Sample ${dept}`, 4.99, 0]];
  let rest = penny(sales);
  const out: Sold[] = [];
  list.forEach(([name, price, share], i) => {
    if (rest <= 0) return;
    const last = i === list.length - 1;
    const qty = last ? Math.max(1, Math.round(rest / penny(price))) : Math.min(Math.round((penny(sales) * share) / penny(price)), Math.floor(rest / penny(price)));
    if (!qty) return;
    const amount = last ? rest : qty * penny(price);
    rest -= amount;
    out.push({ name, qty, sales: amount / 100 });
  });
  return out;
}

/** The same day always gives the same tickets. */
function dice(seed: string) {
  let s = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** `total` cents cut into pieces of the given sizes, the last piece taking what is left. */
function pieces(total: number, size: () => number): number[] {
  const out: number[] = [];
  while (total > 0) {
    let n = Math.min(size(), total);
    if (total - n < 500) n = total;
    out.push(n);
    total -= n;
  }
  return out;
}

const cache = new Map<string, Ticket[]>();
export function ticketsFor(d: Day): Ticket[] {
  if (!d.closeAt || !d.departments.length) return [];
  const key = `${d.id} ${d.closeAt}`, known = cache.get(key);
  if (known) return known;
  const roll = dice(d.id);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(roll() * list.length)];
  type Draft = Omit<Ticket, 'no' | 'time' | 'register' | 'cashier' | 'total' | 'tax'> & { cents: number; tax: number };
  const drafts: Draft[] = [];

  // Merchandise, one to three things to a ticket, with the day's tax spread over what is taxed.
  const units = d.departments.flatMap((x) => itemsSold(x.name, x.close?.sales ?? x.sales).flatMap((it) => split(penny(it.sales), it.qty).map((c) => ({ name: it.name, dept: x.name, c, at: roll() }))));
  units.sort((a, b) => a.at - b.at);
  const goods: Draft[] = [];
  for (let i = 0; i < units.length; ) {
    const some = units.slice(i, i + pick([1, 1, 2, 2, 3]));
    i += some.length;
    const lines: TicketLine[] = [];
    some.forEach((u) => {
      const same = lines.find((l) => l.name === u.name);
      if (same) { same.qty += 1; same.amount = cents(same.amount + u.c / 100); } else lines.push({ name: u.name, dept: u.dept, qty: 1, amount: u.c / 100 });
    });
    goods.push({ kind: 'sale', paid: 'Cash', lines, tax: 0, cents: some.reduce((s, u) => s + u.c, 0) });
  }
  const taxed = goods.map((t) => t.lines.reduce((s, l) => s + (l.dept === 'Grocery' ? 0 : penny(l.amount)), 0));
  const base = taxed.reduce((s, n) => s + n, 0) || 1;
  const tax = penny(d.figures.tax.close ?? 0);
  let owed = 0, given = 0;
  goods.forEach((t, i) => { owed += (tax * taxed[i]) / base; t.tax = Math.round(owed) - given; given += t.tax; t.cents += t.tax; });

  const lottery: Draft[] = (['scratch', 'draw'] as const).flatMap((kind) =>
    pieces(penny(d.figures[kind].close ?? 0), () => pick(kind === 'scratch' ? [500, 1000, 1000, 2000, 2000, 3000] : [200, 300, 500, 1000])).map((c): Draft => ({ kind: 'sale', paid: 'Cash', lines: [{ name: kind === 'scratch' ? 'Scratch Off' : 'Draw Game', lottery: kind, qty: 1, amount: c / 100 }], tax: 0, cents: c })));

  // Account charges are fills of exactly what was charged. The fuel that is left makes the cash and the cards come out even.
  const rest = d.grades.map((g) => ({ name: g.name, left: penny(gradeSales(g)) }));
  const fills: { grade: string; c: number; paid: Ticket['paid']; account?: string }[] = [];
  d.chargeList.filter((x) => x.state !== 'settled' && !x.twin).forEach((x) => x.receipts.forEach((amount) => {
    const g = [...rest].sort((a, b) => b.left - a.left)[0];
    g.left -= penny(amount);
    fills.push({ grade: g.name, c: penny(amount), paid: 'Account', account: x.account });
  }));
  const sum = (list: { cents: number }[]) => list.reduce((s, t) => s + t.cents, 0);
  const fuelLeft = rest.reduce((s, g) => s + g.left, 0);
  const cashAll = sum(goods) + sum(lottery) + fuelLeft - penny(d.figures.network.close ?? 0);
  const least = cashAll - sum(lottery) - fuelLeft, wanted = Math.max(least, cashAll - sum(lottery) - fuelLeft * 0.3);
  let taken = 0;
  goods.forEach((t) => { if (taken < wanted && taken + t.cents <= cashAll - sum(lottery)) taken += t.cents; else t.paid = 'Card'; });
  let fuelCash = cashAll - sum(lottery) - taken;
  rest.forEach((g, i) => {
    const share = i === rest.length - 1 ? 0 : Math.min(g.left, Math.round((fuelCash * g.left) / Math.max(1, rest.slice(i).reduce((s, x) => s + x.left, 0))));
    const cash = i === rest.length - 1 ? Math.min(g.left, fuelCash) : share;
    fuelCash -= cash;
    pieces(cash, () => pick([1000, 2000, 2000, 3000, 4000])).forEach((c) => fills.push({ grade: g.name, c, paid: 'Cash' }));
    pieces(g.left - cash, () => Math.round(1800 + roll() * 5200)).forEach((c) => fills.push({ grade: g.name, c, paid: 'Card' }));
  });
  const pumped: Draft[] = d.grades.flatMap((g) => {
    const mine = fills.filter((x) => x.grade === g.name);
    const all = mine.reduce((s, x) => s + x.c, 0) || 1, volume = penny(g.close?.gallons ?? g.gallons), off = split(penny(g.discount), Math.max(1, Math.min(8, mine.length)));
    let run = 0, put = 0;
    return mine.map((x, i): Draft => {
      run += (volume * x.c) / all;
      const v = Math.round(run) - put;
      put += v;
      return { kind: 'sale', paid: x.paid, account: x.account, where: x.paid === 'Card' ? (roll() < 0.75 ? 'Outside' : 'Inside') : x.paid === 'Cash' ? pick(['Prepaid', 'Inside'] as const) : 'Inside', lines: [{ name: g.name, grade: g.name, gallons: v / 100, qty: 1, amount: x.c / 100, discount: off[i] ? off[i] / 100 : undefined }], tax: 0, cents: x.c };
    });
  });
  drafts.push(...goods, ...lottery, ...pumped);
  drafts.push(
    { kind: 'void', paid: 'Cash', lines: [{ name: 'Sample Cola 20oz', dept: 'Beverages', qty: 1, amount: 2.29 }], tax: 0, cents: 229 },
    { kind: 'void', paid: 'Card', lines: [{ name: 'Sample Lager 30pk', dept: 'Beer', qty: 1, amount: 27.99 }], tax: 0, cents: 2799 },
    { kind: 'refund', paid: 'Cash', lines: [{ name: 'Sample Motor Oil', dept: 'Automotive', qty: 1, amount: 7.99 }], tax: 0, cents: 799 },
    { kind: 'refund', paid: 'Cash', wasCard: true, lines: [{ name: 'Sample Phone Charger', dept: 'Automotive', qty: 1, amount: 12.49 }], tax: 0, cents: 1249 },
    ...d.chargeList.filter((x) => x.twin || (x.state === 'settled' && !x.id.startsWith('fix-'))).flatMap((x) => x.receipts.map((amount): Draft => ({ kind: x.credit ? 'refund' : 'error', paid: 'Account', account: x.account, where: 'Inside', lines: [{ name: 'Unleaded', grade: 'Unleaded', gallons: cents(amount / 2.99), qty: 1, amount }], tax: 0, cents: penny(amount) }))),
  );
  const start = 40000 + Number(d.id.slice(-2)) * 317;
  const out = drafts
    .map((t) => ({ t, time: Math.round(300 + (roll() * 0.55 + roll() * 0.45) * 1125) }))
    .sort((a, b) => a.time - b.time)
    .map(({ t: { cents: c, ...t }, time }, i): Ticket => {
      const register = roll() < 0.62 ? 1 : 2;
      return { ...t, tax: t.tax / 100, no: start + i, time, register, cashier: time < 840 ? (register === 1 ? 'Cashier A' : 'Cashier B') : register === 1 ? 'Cashier C' : 'Cashier D', card: t.paid === 'Card' ? pick(['Visa', 'Visa', 'Visa', 'Mastercard', 'Mastercard', 'Debit', 'Discover', 'American Express']) : undefined, total: c / 100 };
    });
  out.filter((t) => t.kind === 'sale' && t.lines[0].dept).forEach((t, i) => { if (i % 31 === 7) t.lines[0].rung = 'typed'; if (i % 53 === 19) t.lines[0].rung = 'unknown'; });
  out.reverse(); // the latest first, as the register lists them
  cache.set(key, out);
  return out;
}
export const clock = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;

/** What the register's drawer did that day besides sales. */
export interface DrawerEvent { time: number; register: 1 | 2; amount?: number }
export interface DrawerLog { payouts: DrawerEvent[]; loans: DrawerEvent[]; drops: DrawerEvent[]; noSales: DrawerEvent[]; open: DrawerEvent[]; close: DrawerEvent[] }
export function drawerFor(d: Day): DrawerLog | null {
  if (!ticketsFor(d).length) return null;
  const roll = dice(`${d.id} drawer`), at = (from: number, to: number) => Math.round(from + roll() * (to - from)), reg = (): 1 | 2 => (roll() < 0.6 ? 1 : 2);
  const late = (list: DrawerEvent[]) => list.sort((a, b) => b.time - a.time);
  return {
    payouts: late(pieces(penny(d.figures.payouts.close ?? 0), () => [500, 1000, 2000, 2500, 5000][Math.floor(roll() * 5)]).map((c) => ({ time: at(360, 1400), register: reg(), amount: c / 100 }))),
    loans: [{ time: at(600, 700), register: 1, amount: 100 }],
    drops: late([[620, 760], [900, 1010], [1180, 1290]].map(([a, b]) => ({ time: at(a, b), register: reg(), amount: [200, 300, 400][Math.floor(roll() * 3)] }))),
    noSales: late(Array.from({ length: 5 }, () => ({ time: at(360, 1400), register: reg() }))),
    open: [{ time: 292, register: 1 }, { time: 355, register: 2 }], close: [{ time: 1326, register: 2 }, { time: 1427, register: 1 }],
  };
}
