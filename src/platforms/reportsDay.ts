import { FIELD_NAMES, REQUIRED, billsTotal, cents, dayName, emptyDay, type Charge, type Day, type Field, type Payment } from './reports/model';
import { itemsSold, ticketsFor } from './reports/tickets';

/**
 * Made-up days for the Daily Report preview. The Lab is a public page: no name, amount or business here comes from the store's
 * books. Only entries are typed; every total is added up from them in reports/model.ts.
 */

type Pay = Partial<Payment> & Pick<Payment, 'kind' | 'name' | 'amount'>;
interface Seed {
  departments: [string, number][];
  merchandiseOff?: number;
  /** Gallons, sales before discounts, discounts. */
  fuel: Record<'Unleaded' | 'Plus' | 'Super' | 'Ultra' | 'Diesel', [number, number, number]>;
  figures: Partial<Record<Field, number>>;
  singlesTax: number;
  payments: Pay[];
  charges: [account: string, receipts: number[], state?: Charge['state'], twin?: 'charge' | 'refund'][];
  bills?: number[];
  more?: Partial<Day>;
}
const bills = (n: number[]) => Object.fromEntries([100, 50, 20, 10, 5, 1].map((b, i) => [b, n[i] ?? 0]));
const TANKS = (off: [number, number, number]): Day['tanks'] => [
  { name: 'Regular', reading: 5188 + off[0], book: 5188 }, { name: 'Super', reading: 1645 + off[1], book: 1645 }, { name: 'Diesel', reading: 2310 + off[2], book: 2310 },
];

function day(id: string, closeAt: string, s: Seed): Day {
  const d = emptyDay(id);
  const printed = { ...Object.fromEntries(REQUIRED.map((k) => [k, 0])), loyalty: 0, driveOff: 0, settlement: 0, ...s.figures } as Record<Field, number>;
  (Object.keys(FIELD_NAMES) as Field[]).forEach((k) => { d.figures[k] = { value: printed[k], close: k === 'settlement' ? null : printed[k] }; });
  return {
    ...d, closeAt, singlesTax: s.singlesTax, merchandiseOff: s.merchandiseOff ?? 0,
    departments: s.departments.map(([name, sales]) => {
      const items = itemsSold(name, sales).reduce((n, x) => n + x.qty, 0);
      return { name, sales, items, close: { sales, items } };
    }),
    grades: Object.entries(s.fuel).map(([name, [gallons, gross, discount]]) => ({ name, gallons, gross, discount, close: { gallons, gross, discount } })),
    payments: s.payments.map((p, i): Payment => ({ id: `${id}-${i + 1}`, by: 'Cash', confirmed: true, from: 'register', ...p })),
    chargeList: s.charges.map(([account, receipts, state, twin], i) => ({ id: `${id}-c${i + 1}`, account, receipts, state: state ?? 'assigned', ...(twin ? { twin: true, credit: twin === 'refund' } : {}) })),
    count: s.bills ? { bills: bills(s.bills), cash: billsTotal(bills(s.bills)), at: closeAt } : null,
    changes: [{ at: closeAt, what: 'Store Close came in' }],
    ...s.more,
  };
}

const CHRISTMAS_EVE: Seed = {
  departments: [['Beer', 512.4], ['Tobacco', 433.15], ['Kitchen', 268.7], ['Snacks', 141.25], ['Beverages', 126.5], ['Grocery', 68]],
  fuel: { Unleaded: [400, 1204, 8], Plus: [20, 66, 0], Super: [30, 108, 0], Ultra: [10, 41, 0], Diesel: [100, 393, 4] },
  figures: { draw: 120, scratch: 880, tax: 120, network: 2652.5, charges: 240, payouts: 310, certificates: 10, rounding: -0.1 },
  singlesTax: 15.4,
  payments: [
    { kind: 'vendor', name: 'Sample Bread', amount: 86.4, confirmed: false, papers: ['Receipt'] },
    { kind: 'vendor', name: 'Sample Foods', amount: 412, by: 'Check', checkNo: '3107', from: 'typed', invoiceNo: 'A-2041' },
    { kind: 'expense', name: 'Window Cleaning', amount: 24, from: 'typed' },
    { kind: 'account', name: 'Customer A', amount: 214.8, by: 'Check', checkNo: '2088', confirmed: false },
    { kind: 'account', name: 'Customer B', amount: 150.65 },
    { kind: 'storeCheck', name: 'Store Check', amount: 35.2, by: 'Check', checkNo: '5501', confirmed: false },
  ],
  charges: [['Customer A', [81.5, 60]], ['Customer D', [62.25]], ['SAMPLE NAME', [36.25], 'unassigned'], ['Account Error', [18], 'settled']],
  more: {
    tanks: TANKS([12, -5, 0]), drawer: bills([0, 0, 5, 10, 14, 30]), events: { delivery: [['Regular', 2000], ['Diesel', 1000]] },
    changes: [{ at: 'Thu, Dec 24, 11:52 PM', what: 'Store Close came in' }, { at: 'Fri, Dec 25, 5:30 AM', what: 'Tank Readings came in' }, { at: 'Fri, Dec 25, 8:14 AM', what: 'Sample Foods added, 412.00' }],
  },
};

const hard = day('2026-12-18', 'Fri, Dec 18, 11:56 PM', {
  departments: [['Beer', 640.1], ['Kitchen', 455.35], ['Tobacco', 372.2], ['Pizza', 188.4], ['Beverages', 176.15], ['Singles', 140.9], ['Grocery', 92.3], ['Snacks', 84.6], ['Automotive and Household', 52], ['Propane', 47.98], ['Wings', 33.5], ['Pizza Hunks', 29.02], ['Gift Certificates', 25], ['Wine', 17.5], ['Tokens Out', 10]],
  merchandiseOff: -5,
  fuel: { Unleaded: [510, 1541, 11], Plus: [25, 88, 0], Super: [40, 142, 0], Ultra: [15, 60, 0], Diesel: [160, 586, 6] },
  figures: { draw: 140, scratch: 1260, tax: 200, network: 3250, charges: 310, payouts: 420, certificates: 25, loyalty: 3.1, rounding: -0.1, settlement: 3 },
  singlesTax: 31.8,
  payments: [
    { kind: 'vendor', name: 'Sample Restaurant Supply and Equipment Company', amount: 140, papers: ['Receipt'] },
    { kind: 'vendor', name: 'Sample Snacks', amount: 18.75, error: 'Rung twice' },
    { kind: 'payroll', name: 'Employee A', amount: 60, from: 'typed' },
    { kind: 'loan', name: 'Employee B', amount: 40, from: 'typed' },
    { kind: 'atm', name: 'ATM Funding', amount: 200, from: 'typed' },
    { kind: 'storeCheck', name: 'Store Check', amount: 62, by: 'Check', checkNo: '5488' },
    { kind: 'otherCheck', name: 'Sample Rebate', amount: 40, by: 'Check', checkNo: '71034', from: 'typed' },
    { kind: 'account', name: 'Customer B', amount: 120, by: 'EFT', from: 'accounts' },
  ],
  charges: [['Customer A', [90, 70]], ['Customer C', [82.5]], ['Account Error', [67.5], 'unverified'], ['Account Error', [45], 'unverified', 'charge'], ['Account Error', [45], 'unverified', 'refund']],
  bills: [4, 1, 60, 12, 10, 20],
  more: { tanks: TANKS([-18, 6, 31]), lotto: { drawSales: 140, drawPayouts: 95, scratchPayouts: 325, drawCredits: 0 }, drawer: bills([0, 0, 5, 10, 14, 30]), unlisted: [{ name: 'Sample Ice', amount: 7 }] },
});

const TUESDAY: Seed = {
  departments: [['Beer', 402.25], ['Tobacco', 366.5], ['Kitchen', 188.75], ['Snacks', 121.3], ['Beverages', 101.2]],
  fuel: { Unleaded: [310, 930, 0], Plus: [10, 34, 0], Super: [20, 72, 0], Ultra: [5, 21, 0], Diesel: [85, 273, 0] },
  figures: { draw: 70, scratch: 630, tax: 90, network: 2205, charges: 130, payouts: 180, rounding: -0.02 },
  singlesTax: 11.4,
  payments: [{ kind: 'vendor', name: 'Sample Ice', amount: 22, from: 'typed' }],
  charges: [['Customer A', [82]], ['Customer D', [48]]],
  bills: [1, 0, 30, 4, 3, 5],
  more: {
    noChecks: true, tanks: TANKS([7, 3, -2]), lotto: { drawSales: 70, drawPayouts: 55, scratchPayouts: 125, drawCredits: 0 }, drawer: bills([0, 0, 5, 10, 14, 30]),
    isFinished: true, finished: [{ at: 'Tue, Dec 22, 11:58 PM', short: -25.02 }],
    late: [{ at: 'Wed, Dec 23, 9:05 AM', what: 'Sample Ice added, 22.00', before: -25.02, after: -3.02 }],
    changes: [{ at: 'Tue, Dec 22, 11:50 PM', what: 'Store Close came in' }, { at: 'Tue, Dec 22, 11:55 PM', what: 'Cash counted, 760.00' }, { at: 'Tue, Dec 22, 11:58 PM', what: 'Finished' }, { at: 'Wed, Dec 23, 9:05 AM', what: 'Sample Ice added, 22.00' }],
  },
};

const DAYS: Day[] = [
  day('2026-12-24', 'Thu, Dec 24, 11:52 PM', CHRISTMAS_EVE),
  day('2026-12-23', 'Wed, Dec 23, 11:49 PM', {
    departments: [['Tobacco', 398.2], ['Beer', 351.75], ['Kitchen', 215.4], ['Beverages', 142.1], ['Snacks', 117.55], ['Grocery', 75]],
    fuel: { Unleaded: [350, 1056, 6], Plus: [15, 51, 0], Super: [25, 90, 0], Ultra: [5, 21, 0], Diesel: [90, 288, 0] },
    figures: { draw: 95, scratch: 705, tax: 100, network: 2310, charges: 162.5, payouts: 275, rounding: 0.05 },
    singlesTax: 11.7,
    payments: [
      { kind: 'vendor', name: 'Sample Ice', amount: 48.6, papers: ['Receipt'] },
      { kind: 'vendor', name: 'Sample Foods', amount: 268, by: 'Check', checkNo: '3106', from: 'typed', invoiceNo: 'A-2029' },
      { kind: 'account', name: 'Customer C', amount: 75, by: 'Check', checkNo: '1190' },
    ],
    charges: [['Customer A', [74.25]], ['Customer C', [48]], ['SAMPLE NAME', [40.25], 'unassigned']],
    bills: [2, 0, 30, 6, 8, 5],
    more: { tanks: TANKS([4, 0, -9]), drawer: bills([0, 0, 5, 10, 14, 30]), events: { priceChange: true }, closePdf: false },
  }),
  day('2026-12-22', 'Tue, Dec 22, 11:50 PM', TUESDAY),
  { ...emptyDay('2026-12-21'), payments: [{ id: '2026-12-21-1', kind: 'vendor', name: 'Sample Ice', amount: 35, by: 'Cash', confirmed: true, from: 'typed' }], changes: [{ at: 'Mon, Dec 21, 4:20 PM', what: 'Sample Ice added, 35.00' }] },
  {
    ...day('2026-12-19', 'Sat, Dec 19, 11:51 PM', { ...CHRISTMAS_EVE, payments: CHRISTMAS_EVE.payments.map((p) => (['vendor', 'expense'].includes(p.kind) ? { ...p, confirmed: true } : p.name === 'Customer B' ? { ...p, name: 'SAMPLE NAME', unassigned: true } : p)), more: { ...CHRISTMAS_EVE.more, events: {}, changes: [{ at: 'Sat, Dec 19, 11:51 PM', what: 'Store Close came in' }] } }),
    countDraft: { bills: { 100: 2, 20: 45 } },
  },
  hard,
];

/** An account error put right before the report was opened keeps what was done about it. */
const settled = (d: Day): Day => ({ ...d, fixes: Object.fromEntries(ticketsFor(d).filter((t) => t.kind === 'error' && d.chargeList.some((c) => c.state === 'settled' && c.receipts.includes(t.total))).map((t) => [t.no, { what: 'payment', paidWith: 'Paid Later', why: 'Paid inside on the next ticket' }])) });
/** Every day that has something saved to it, by date. Any other day opens empty. */
export const SAMPLE_DAYS: Record<string, Day> = Object.fromEntries(DAYS.map((d) => [d.id, settled(d)]));
SAMPLE_DAYS['2026-12-22'].finished[0].copy = { ...SAMPLE_DAYS['2026-12-22'], payments: [], noExpenses: true, late: [] };
// A second Store Close for a finished day: one department came out 3.00 higher.
SAMPLE_DAYS['2026-12-22'].newer = day('2026-12-22', 'Wed, Dec 23, 6:10 AM', { ...TUESDAY, payments: [], more: undefined, departments: TUESDAY.departments.map(([n, x]) => [n, n === 'Snacks' ? 124.3 : x]) });

/** The Store Close a day without one gets when he imports it. */
export const arrivalFor = (id: string): Day => day(id, `${dayName(id)}, 11:53 PM`, {
  departments: [['Beer', 388.4], ['Tobacco', 341.2], ['Kitchen', 176.9], ['Beverages', 118.35], ['Snacks', 104.15], ['Grocery', 51]],
  fuel: { Unleaded: [320, 960, 0], Plus: [12, 40.8, 0], Super: [22, 79.2, 0], Ultra: [5, 21, 0], Diesel: [84, 269, 0] },
  figures: { draw: 80, scratch: 620, tax: 88, network: 2140, charges: 96.5, payouts: 195, rounding: 0.03 },
  singlesTax: 10.6,
  payments: [{ kind: 'vendor', name: 'Sample Ice', amount: 35, confirmed: false }],
  charges: [['Customer A', [58]], ['Customer D', [38.5]]],
});
export const FIRST_DAY = '2026-12-24';
/** Checked when the page loads in development: the sample days still come to what the design says. */
export const EXPECTED: Record<string, { sales: number; short: number | null }> = {
  '2026-12-24': { sales: 4470, short: null }, '2026-12-23': { sales: 3700, short: cents(1.15) }, '2026-12-22': { sales: 3300, short: -3.02 }, '2026-12-18': { sales: 6360, short: -7 },
};
