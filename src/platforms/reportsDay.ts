/**
 * Made-up days for the Reports preview. The Lab is a public page, so nothing here comes from the store's books.
 * Every total is added up from the lines above it, never typed.
 */
export type Tab = 'overview' | 'sales' | 'revenue' | 'expenses';

export interface Line {
  id: string;
  name: string;
  /** null: not known yet (the cash before the deposit is counted). */
  amount: number | null;
  gallons?: number;
  how?: 'Cash' | 'Check' | 'ACH';
}
export interface Group {
  id: string;
  lines: Line[];
}
export interface Day {
  id: string;
  long: string;
  short: string;
  state: 'open' | 'counted' | 'finished';
  delivery?: number;
  sales: Group[];
  revenue: Group[];
  deposit: Line[];
  expenses: Line[];
  payments: Line[];
}

const cents = (n: number) => Math.round(n * 100) / 100;
export const sum = (lines: Line[]): number | null => (lines.some((l) => l.amount === null) ? null : cents(lines.reduce((s, l) => s + (l.amount ?? 0), 0)));
export const sumGroups = (groups: Group[]): number | null => {
  const t = groups.map((g) => sum(g.lines));
  return t.some((x) => x === null) ? null : cents(t.reduce<number>((s, x) => s + (x ?? 0), 0));
};
export const gallonsOf = (g: Group) => cents(g.lines.reduce((s, l) => s + (l.gallons ?? 0), 0));

const DEPARTMENTS: [string, number][] = [['Beer', 612.4], ['Kitchen', 438.15], ['Tobacco', 351.2], ['Pizza', 248.75], ['Beverages', 196.3], ['Singles', 142.85], ['Grocery', 96.1], ['Snacks', 88.45], ['Automotive', 47.9], ['Wine', 32.6]];
const GRADES: [string, number, number][] = [['Unleaded', 612.48, 2.999], ['Plus', 71.2, 3.499], ['Super', 24.36, 3.899], ['Diesel', 288.75, 3.599]];

/** `off` is what the count came out over (+) or short (−); null leaves the day uncounted. */
function day(id: string, long: string, short: string, state: Day['state'], scale: number, off: number | null, delivery?: number): Day {
  const line = (key: string, name: string, n: number): Line => ({ id: key, name, amount: cents(n * scale) });
  const sales: Group[] = [
    { id: 'Merchandise', lines: DEPARTMENTS.map(([n, a]) => line(`dept:${n}`, n, a)) },
    { id: 'Lottery', lines: [line('lot:draw', 'Draw Games', 92), line('lot:scratch', 'Scratch Offs', 1240)] },
    { id: 'Tax', lines: [line('tax:sales', 'Tax', 171.36), line('tax:singles', 'Singles Tax', 22.14)] },
    { id: 'Fuel', lines: GRADES.map(([n, g, p]) => ({ id: `fuel:${n}`, name: n, gallons: cents(g * scale), amount: cents(cents(g * scale) * p) })) },
  ];
  const expenses: Line[] = [
    { id: 'exp:ice', name: 'Ice Delivery', amount: cents(86.5 * scale), how: 'Cash' },
    { id: 'exp:paper', name: 'Newspapers', amount: cents(12.75 * scale), how: 'Cash' },
  ];
  const payments: Line[] = [
    { id: 'pay:a', name: 'Sample Account A', amount: cents(420 * scale), how: 'Check' },
    { id: 'pay:b', name: 'Sample Account B', amount: cents(185.25 * scale), how: 'Check' },
  ];
  const network = line('rev:network', 'Sunoco Network', 3480.2);
  const charges = line('rev:charges', 'Account Charges', 512.6);
  const lottery = line('rev:lottery', 'Lottery Payouts', 1115);
  const vendor: Line = { id: 'rev:vendor', name: 'Vendor Payouts', amount: sum(expenses) };
  const certificates = line('rev:certificates', 'Certificates Redeemed', 25);
  const known = [network, charges, lottery, vendor, certificates].reduce((s, l) => s + (l.amount ?? 0), 0);
  const cash = off === null ? null : cents((sumGroups(sales) ?? 0) - known + off);
  return {
    id, long, short, state, delivery, sales, expenses, payments,
    revenue: [
      { id: 'Taken In', lines: [{ id: 'rev:cash', name: 'Cash', amount: cash }, network, charges] },
      { id: 'Paid From the Drawer', lines: [lottery, vendor] },
      { id: 'Adjustments', lines: [certificates] },
    ],
    deposit: [{ id: 'dep:cash', name: 'Cash', amount: cash }, ...payments.map((p) => ({ ...p, id: `dep:${p.id}` }))],
  };
}

export const DAYS: Day[] = [
  day('2026-12-22', 'Tuesday, December 22', 'Tue, Dec 22', 'open', 0.62, null),
  day('2026-12-21', 'Monday, December 21', 'Mon, Dec 21', 'counted', 1, -18.4, 3500),
  day('2026-12-20', 'Sunday, December 20', 'Sun, Dec 20', 'finished', 0.84, 2.15),
  day('2026-12-19', 'Saturday, December 19', 'Sat, Dec 19', 'finished', 1.22, 0),
];

/** The day with the cash counted in the preview filled in. */
export function withCount(d: Day, c?: { state: Day['state']; cash?: number }): Day {
  if (!c) return d;
  const fill = (l: Line): Line => (l.amount === null && c.cash !== undefined ? { ...l, amount: c.cash } : l);
  return { ...d, state: c.state, revenue: d.revenue.map((g) => ({ ...g, lines: g.lines.map(fill) })), deposit: d.deposit.map(fill) };
}
