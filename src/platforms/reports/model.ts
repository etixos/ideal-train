/**
 * The day's books for the Daily Report preview: what is kept, and every sum the page shows.
 * No total is ever typed. A figure on the page comes from `sums(day)` and nowhere else.
 */

export const cents = (n: number) => Math.round(n * 100) / 100;
const add = (list: number[]) => cents(list.reduce((s, n) => s + n, 0));

/** The report's own figures, as the Store Close prints them. Discounts are kept as minus figures. */
export type Field =
  | 'storeSales' | 'fuelSales' | 'fuelDiscounts' | 'nonFuel' | 'otherDiscounts' | 'scratch' | 'draw' | 'payouts' | 'tax'
  | 'network' | 'charges' | 'certificates' | 'rounding' | 'loyalty' | 'driveOff' | 'settlement';
/** The thirteen that must be in before a day can finish, in the order the Store Close prints them. */
export const REQUIRED: Field[] = ['storeSales', 'fuelSales', 'fuelDiscounts', 'nonFuel', 'otherDiscounts', 'scratch', 'draw', 'payouts', 'tax', 'network', 'charges', 'certificates', 'rounding'];
export const FIELD_NAMES: Record<Field, string> = {
  storeSales: 'Store Sales', fuelSales: 'Fuel Sales', fuelDiscounts: 'Fuel Discounts', nonFuel: 'Non-Fuel Sales', otherDiscounts: 'Merchandise Discounts',
  scratch: 'Scratch Offs', draw: 'Draw Games', payouts: 'Lottery Payouts', tax: 'Tax', network: 'Sunoco Network', charges: 'Account Charges',
  certificates: 'Certificates Redeemed', rounding: 'Cash Rounding', loyalty: 'Tobacco Loyalty', driveOff: 'Drive Off', settlement: 'Settlement Adjustment',
};
export interface Figure {
  value: number | null;
  /** What the Store Close printed. It stays when the figure is changed. */
  close: number | null;
}
export interface Department { name: string; sales: number; items: number; close: { sales: number; items: number } | null }
export interface Grade { name: string; gallons: number; gross: number; discount: number; close: { gallons: number; gross: number; discount: number } | null }

export type PayKind = 'vendor' | 'expense' | 'payroll' | 'loan' | 'atm' | 'other' | 'account' | 'storeCheck' | 'otherCheck' | 'repayment' | 'cashIn';
export const KIND_NAMES: Record<PayKind, string> = {
  vendor: 'Vendor', expense: 'Store Expense', payroll: 'Payroll', loan: 'Employee Loan', atm: 'ATM Funding', other: 'Other Cash Out',
  account: 'Account Payment', storeCheck: 'Store Check', otherCheck: 'Other Check', repayment: 'Loan Repayment', cashIn: 'Other Cash In',
};
export type PaidBy = 'Cash' | 'EFT' | 'Check';
/** Any payment, in or out. The same record wherever it shows. */
export interface Payment {
  id: string;
  kind: PayKind;
  name: string;
  by: PaidBy;
  checkNo?: string;
  amount: number;
  confirmed: boolean;
  /** Where it came from: one from the register can be marked an error, never deleted; one kept in Accounts opens there. */
  from: 'register' | 'typed' | 'accounts';
  invoiceNo?: string;
  papers?: string[];
  note?: string;
  /** Marked as an error: why. It stays in the list, out of every total. */
  error?: string;
  /** What a register payout was before it was made a person's pay, so it can be put back. */
  began?: { kind: PayKind; name: string };
  /** The register sent a name no customer has yet. */
  unassigned?: boolean;
  /** The money a fixed ticket gave back: it opens that ticket. */
  ticket?: string;
}
export const MONEY_IN: PayKind[] = ['account', 'storeCheck', 'otherCheck', 'repayment', 'cashIn'];
export const EXPENSE_KINDS: PayKind[] = ['vendor', 'expense', 'payroll'];
export const DRAWER_KINDS: PayKind[] = [...EXPENSE_KINDS, 'loan', 'atm', 'other'];

export const BILLS = [100, 50, 20, 10, 5, 1] as const;
/** What is counted beside the usual bills, only when there is any. */
export const OTHER_MONEY = [[2, '$2'], [0.25, 'Quarters'], [0.1, 'Dimes'], [0.05, 'Nickels'], [0.01, 'Pennies']] as const;
/** How many of each, by what one is worth. `amount` stands instead when the cash was typed as one total. */
export interface Tally { bills: Record<number, number>; amount?: number }
export interface Count extends Tally { cash: number; at: string }
export interface Tank { name: 'Regular' | 'Super' | 'Diesel'; reading: number | null; book: number | null }
export interface Lotto { drawSales: number; drawPayouts: number; scratchPayouts: number; drawCredits: number }
/** `twin`: one side of a charge and a refund that may cancel each other; `credit` marks the refund. Neither is in the day's sales. */
export interface Charge { id: string; account: string; receipts: number[]; state: 'assigned' | 'unassigned' | 'unverified' | 'settled'; customer?: string; was?: Charge['state']; twin?: boolean; credit?: boolean }
/** What was put right on a register ticket. The receipt itself never changes. */
export interface Fix { what: 'payment' | 'refund' | 'void'; paidWith?: PaidWith; customer?: string; lines?: number[]; why: string; /** The other ticket of a cancelled pair. */ with?: string }
export type PaidWith = 'Customer' | 'Paid Later' | 'Cash' | 'Card' | 'Not Paid' | 'Cancel With Refund' | 'Cancel With Charge';
export interface Change { at: string; what: string }
export interface LateChange extends Change { before: number | null; after: number | null }

export interface Day {
  id: string;
  /** When the Store Close came in; null when there is none. */
  closeAt: string | null;
  /** Its PDF is here. One that came in without it can have it attached. */
  closePdf: boolean;
  /** The Store Closes a newer one took the place of, the latest first. */
  olderCloses: Day[];
  departments: Department[];
  /** What the Store Close printed for merchandise beyond its own departments. */
  merchandiseOff: number;
  grades: Grade[];
  figures: Record<Field, Figure>;
  /** The part of the Store Close's tax that is Singles Tax. */
  singlesTax: number;
  payments: Payment[];
  count: Count | null;
  /** A first count left part way: how many of each bill. */
  countDraft: Tally | null;
  /** Counts a recount took the place of, the latest first. */
  pastCounts: Count[];
  recountDraft: Tally | null;
  depositedOn: string | null;
  /** The day has no expenses, and he said so. */
  noExpenses: boolean;
  noChecks: boolean;
  tanks: Tank[];
  lotto: Lotto | null;
  drawer: Record<number, number> | null;
  chargeList: Charge[];
  /** By ticket number. */
  fixes: Record<string, Fix>;
  /** Payments the Store Close lists that are not on the report. */
  unlisted: { name: string; amount: number }[];
  /** A Store Close that came in after this one. */
  newer: Day | null;
  note: string;
  salesReviewed: boolean;
  changes: Change[];
  finished: { at: string; short: number | null; /** The day as it stood. */ copy?: Day }[];
  isFinished: boolean;
  late: LateChange[];
  events: { /** Gallons that came in, by tank. */ delivery?: [Tank['name'], number][]; priceChange?: boolean };
}

export function emptyDay(id: string): Day {
  const blank = () => ({ value: null, close: null });
  return {
    id, closeAt: null, closePdf: true, olderCloses: [], departments: [], merchandiseOff: 0, grades: [], singlesTax: 0,
    figures: { storeSales: blank(), fuelSales: blank(), fuelDiscounts: blank(), nonFuel: blank(), otherDiscounts: blank(), scratch: blank(), draw: blank(), payouts: blank(), tax: blank(), network: blank(), charges: blank(), certificates: blank(), rounding: blank(), loyalty: { value: 0, close: null }, driveOff: { value: 0, close: null }, settlement: { value: 0, close: null } },
    payments: [], count: null, countDraft: null, pastCounts: [], recountDraft: null, depositedOn: null, noExpenses: false, noChecks: false,
    tanks: [], lotto: null, drawer: null, chargeList: [], fixes: {}, unlisted: [], newer: null, note: '', salesReviewed: false, changes: [], finished: [], isFinished: false, late: [], events: {},
  };
}

/* Dates and words */

const parse = (id: string) => new Date(`${id}T12:00:00`);
export const TODAY = '2026-12-26';
/** Thu, Dec 24; the year only when it is not this one. */
export function dayName(id: string): string {
  const d = parse(id);
  const text = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return id.slice(0, 4) === TODAY.slice(0, 4) ? text : `${text}, ${id.slice(0, 4)}`;
}
export function shiftDay(id: string, by: number): string {
  const d = parse(id);
  d.setDate(d.getDate() + by);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const now = () => `${dayName(TODAY)}, ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;

/** 1,204.00, a minus sign before a minus figure, and a dash for one that is not in yet. */
export function money(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return '–';
  const text = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return n < 0 && !/^[0.,]*$/.test(text) ? `−${text}` : text;
}
export const dollars = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n < 0 ? `−$${money(-n)}` : `$${money(n)}`);
export const countOf = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/* Sums */

export const live = (d: Day) => d.payments.filter((p) => !p.error);
const paid = (d: Day, kinds: PayKind[], by?: PaidBy) => add(live(d).filter((p) => kinds.includes(p.kind) && (!by || p.by === by)).map((p) => p.amount));
export const gradeSales = (g: Grade) => cents(g.gross - g.discount);
/** Cash taken in that is not a sale: account payments, repayments, other cash. Only whole dollars go to the bank. */
export const cashReceipts = (d: Day) => live(d).filter((p) => p.by === 'Cash' && ['account', 'repayment', 'cashIn'].includes(p.kind));
export const checksIn = (d: Day) => live(d).filter((p) => p.by === 'Check' && MONEY_IN.includes(p.kind));
export const expensesOf = (d: Day) => live(d).filter((p) => EXPENSE_KINDS.includes(p.kind));
export const billsTotal = (bills: Record<number, number>) => add(Object.entries(bills).map(([b, n]) => Number(b) * n));
export const tallyTotal = (t: Tally) => t.amount ?? billsTotal(t.bills);
export const hasTally = (t: Tally | null) => !!t && (t.amount !== undefined || Object.keys(t.bills).length > 0);

const all = (...n: (number | null)[]): number | null => (n.some((x) => x === null) ? null : add(n as number[]));

export interface Sums {
  merchandise: number | null; lottery: number | null; tax: number | null; fuel: number | null; gallons: number | null; sales: number | null;
  /** What Total Sales holds beyond the four groups: only when a typed Store Sales disagrees with its parts. */
  salesOff: number;
  salesCash: number | null; storeChecks: number; takenIn: number | null;
  out: Record<'vendor' | 'expense' | 'payroll' | 'loan' | 'atm' | 'other', number>; paidOut: number | null;
  adjustments: number | null; revenue: number | null;
  /** Under zero is short, over zero is over. */
  short: number | null;
  /** The cash the sales should have left. */
  expected: number | null;
  cash: number | null; checks: number; deposit: number | null; centsKept: number; receiptsCash: number;
  expenses: number; accountPayments: number;
}
export function sums(d: Day): Sums {
  const f = (k: Field) => d.figures[k].value;
  const itemized = d.departments.length > 0 || d.grades.length > 0;
  const lottery = all(f('draw'), f('scratch'));
  const tax = f('tax');
  const merchandise = itemized ? cents(add(d.departments.map((x) => x.sales)) + d.merchandiseOff) : plus(all(f('nonFuel'), f('otherDiscounts'), f('payouts')), lottery === null ? null : -lottery);
  const fuel = itemized ? add(d.grades.map(gradeSales)) : all(f('fuelSales'), f('fuelDiscounts'));
  const parts = all(merchandise, lottery, tax, fuel);
  const sales = itemized ? parts : all(f('storeSales'), f('payouts'));

  const receipts = cashReceipts(d);
  const whole = add(receipts.map((p) => Math.floor(p.amount)));
  const cash = d.count?.cash ?? null;
  const salesCash = cash === null ? null : cents(cash - whole);
  const storeChecks = paid(d, ['storeCheck']);
  const takenIn = all(salesCash, storeChecks, f('network'), f('charges'));
  const out = { vendor: paid(d, ['vendor'], 'Cash'), expense: paid(d, ['expense'], 'Cash'), payroll: paid(d, ['payroll'], 'Cash'), loan: paid(d, ['loan'], 'Cash'), atm: paid(d, ['atm'], 'Cash'), other: paid(d, ['other'], 'Cash') };
  const paidOut = all(f('payouts'), f('driveOff'), ...Object.values(out));
  const adjustments = all(f('certificates'), f('loyalty'), f('rounding'), f('settlement'));
  const revenue = all(takenIn, paidOut, adjustments);
  const checks = add(checksIn(d).map((p) => p.amount));
  return {
    merchandise, lottery, tax, fuel, gallons: d.grades.length ? add(d.grades.map((g) => g.gallons)) : null, sales,
    salesOff: sales !== null && parts !== null ? cents(sales - parts) : 0,
    salesCash, storeChecks, takenIn, out, paidOut, adjustments, revenue,
    short: revenue === null || sales === null ? null : cents(revenue - sales),
    expected: sales === null || paidOut === null || adjustments === null || f('network') === null || f('charges') === null ? null : cents(sales - storeChecks - f('network')! - f('charges')! - paidOut - adjustments),
    cash, checks, deposit: cash === null ? null : cents(cash + checks),
    receiptsCash: whole, centsKept: cents(whole - add(receipts.map((p) => p.amount))),
    expenses: add(expensesOf(d).map((p) => p.amount)), accountPayments: paid(d, ['account']),
  };
}
const plus = (a: number | null, b: number | null) => (a === null || b === null ? null : cents(a + b));
/** What the typed parts of Store Sales come to, once they are all in. */
export function storeSalesParts(v: Partial<Record<Field, number | null>>): number | null {
  return all(v.fuelSales ?? null, v.fuelDiscounts ?? null, v.nonFuel ?? null, v.otherDiscounts ?? null, v.tax ?? null);
}
export const shortWord = (n: number | null) => (n === null || n === 0 ? 'Short / Over' : n < 0 ? 'Short' : 'Over');

/* What is left */

/** The thirteen figures that are not in. */
export const missing = (d: Day): Field[] => REQUIRED.filter((k) => d.figures[k].value === null);
export const waiting = (list: Payment[]) => list.filter((p) => !p.confirmed).length;
export const unassigned = (d: Day) => d.chargeList.filter((c) => c.state === 'unassigned').length;
export const unverified = (d: Day) => d.chargeList.filter((c) => c.state === 'unverified').length;
export const chargeSum = (c: Charge) => cents((c.credit ? -1 : 1) * add(c.receipts));
/** A total is a dash until something is known of it, and 0.00 after. The page, an open item and the count all ask here. */
export const expensesKnown = (d: Day) => expensesOf(d).length > 0 || d.noExpenses;
export const checksKnown = (d: Day) => checksIn(d).length > 0 || d.noChecks || !!d.count;
export const paymentsKnown = (d: Day) => d.payments.some((p) => p.kind === 'account') || !!d.closeAt || d.departments.length > 0 || Object.values(d.figures).some((x) => x.value);
/** Expenses in their one order: vendors, store expenses, payroll. */
export const expenseList = (d: Day) => d.payments.filter((p) => EXPENSE_KINDS.includes(p.kind)).sort((a, b) => EXPENSE_KINDS.indexOf(a.kind) - EXPENSE_KINDS.indexOf(b.kind));

/* Counts against the books. Off is always what was read or typed, less the other. */

/** A tank within this many gallons of its book agrees. */
export const TANK_NEAR = 25;
export const tankOff = (t: Tank) => (t.reading === null || t.book === null ? null : cents(t.reading - t.book));
export const lottoRows = (d: Day): { name: string; register: number | null; report: number; off: number | null }[] => {
  const l = d.lotto;
  if (!l) return [];
  const row = (name: string, register: number | null, report: number) => ({ name, register, report, off: register === null ? null : cents(report - register) });
  return [row('Draw Games', d.figures.draw.value, cents(l.drawSales - l.drawCredits)), row('Payouts', d.figures.payouts.value, cents(l.drawPayouts + l.scratchPayouts))];
};
export const tanksOff = (d: Day) => d.tanks.map(tankOff).filter((n): n is number => n !== null && Math.abs(n) > TANK_NEAR);
export const lottoOff = (d: Day) => lottoRows(d).map((r) => r.off).filter((n): n is number => !!n);
const offWords = (list: number[], digits = 2, unit = '') => (!list.length ? 'Entered' : list.length === 1 ? `Off ${money(list[0], digits)}${unit}` : `${list.length} off`);
export const tankWords = (d: Day) => (d.tanks.some((t) => t.reading !== null) ? offWords(tanksOff(d), 0, ' GAL') : '–');
export const lottoWords = (d: Day) => (d.lotto ? offWords(lottoOff(d)) : '–');
/** The Store Close, or the Store Sales he typed, less what the lines come to. One figure with one sign wherever it shows. */
export const salesOff = (d: Day) => d.merchandiseOff || sums(d).salesOff;
/** What that line is called: a day with no Store Close has only the Store Sales he typed. */
export const offName = (d: Day) => (d.closeAt ? 'Store Close Difference' : 'Store Sales Difference');
/** The lines and the Store Close do not meet, and he has not said why yet. */
export const offWaits = (d: Day) => !!salesOff(d) && !(d.salesReviewed && d.note.trim());

export interface Todo { id: string; name: string; words: string; opens: string; holds: boolean }
/** What still holds Finish, then what can wait. Short or Over of any size never holds a day. */
export function left(d: Day): Todo[] {
  if (d.isFinished) return [];
  const list: Todo[] = [];
  const put = (holds: boolean, id: string, name: string, words: string, opens: string) => list.push({ id, name, words, opens, holds });
  const gone = missing(d).length;
  if (gone) put(true, 'numbers', 'Numbers', `${gone} missing`, 'numbers');
  const spent = expensesOf(d);
  if (waiting(spent)) put(true, 'expenses', 'Expenses', `${waiting(spent)} not confirmed`, 'total:expenses');
  else if (!spent.length && !d.noExpenses) put(true, 'expenses', 'Expenses', '–', 'total:expenses');
  if (!d.count) put(true, 'deposit', 'Deposit', hasTally(d.countDraft) ? 'Count started' : '–', 'dep:cash');
  else if (hasTally(d.recountDraft)) put(true, 'deposit', 'Deposit', 'Recount started', 'dep:cash');
  const checks = checksIn(d);
  if (waiting(checks)) put(true, 'checks', 'Checks', `${waiting(checks)} not confirmed`, 'dep:checks');
  else if (!checks.length && !d.noChecks && d.count) put(true, 'checks', 'Checks', '–', 'dep:checks');
  if (offWaits(d)) put(true, 'details', 'Sales Details', money(salesOff(d)), 'details');
  if (d.figures.settlement.value && !d.note.trim()) put(true, 'settlement', FIELD_NAMES.settlement, 'No note', 'fig:settlement');
  if (!d.tanks.some((t) => t.reading !== null)) put(false, 'tanks', 'Tank Readings', '–', 'count:tanks');
  if (!d.lotto) put(false, 'lotto', 'Lotto Report', '–', 'count:lotto');
  const loose = [unassigned(d) && `${unassigned(d)} not assigned`, unverified(d) && `${unverified(d)} not verified`].filter(Boolean);
  if (loose.length) put(false, 'charges', FIELD_NAMES.charges, loose.join(', '), 'fig:charges');
  const strangers = live(d).filter((p) => p.unassigned);
  if (strangers.length) put(false, 'payments', 'Account Payments', `${strangers.length} not assigned`, strangers.length === 1 ? `pay:${strangers[0].id}` : 'total:payments');
  if (d.newer) put(false, 'newer', 'Store Close', 'Newer one', 'import:close');
  return list;
}

/* Changes. Each takes a day and gives back a new one. */

export const setFigure = (d: Day, k: Field, value: number): Day => {
  const was = d.figures[k].value;
  const figures = { ...d.figures, [k]: { ...d.figures[k], value: cents(value) } };
  // A part of a typed Store Sales moves it by the same amount, so a difference already there is kept and never written over.
  if (!d.departments.length && ['fuelSales', 'fuelDiscounts', 'nonFuel', 'otherDiscounts', 'tax'].includes(k) && was !== null && figures.storeSales.value !== null) {
    figures.storeSales = { ...figures.storeSales, value: cents(figures.storeSales.value + value - was) };
  }
  // Departments are already net of discounts: with them in, a merchandise discount moves nothing else.
  if (k === 'otherDiscounts' && d.departments.length) return { ...d, figures };
  return { ...d, figures, salesReviewed: ['scratch', 'draw', 'payouts', 'tax', 'storeSales', 'fuelSales', 'fuelDiscounts', 'nonFuel', 'otherDiscounts'].includes(k) ? false : d.salesReviewed };
};
export const setDepartment = (d: Day, name: string, sales: number, items: number): Day => ({ ...d, salesReviewed: false, departments: d.departments.map((x) => (x.name === name ? { ...x, sales: cents(sales), items } : x)) });
export const setGrade = (d: Day, name: string, gallons: number, gross: number): Day => ({ ...d, salesReviewed: false, grades: d.grades.map((x) => (x.name === name ? { ...x, gallons: cents(gallons), gross: cents(gross) } : x)) });
export const confirmWhere = (d: Day, which: (p: Payment) => boolean, confirmed: boolean): Day => ({ ...d, payments: d.payments.map((p) => (which(p) && !p.error ? { ...p, confirmed } : p)) });

/** What a payment is, once and for good: a new one goes to the end, an old one keeps its place. */
export const putPayment = (d: Day, p: Payment): Day => ({ ...d, noExpenses: d.noExpenses && !EXPENSE_KINDS.includes(p.kind), noChecks: d.noChecks && !(p.by === 'Check' && MONEY_IN.includes(p.kind)), payments: d.payments.some((x) => x.id === p.id) ? d.payments.map((x) => (x.id === p.id ? p : x)) : [...d.payments, p] });
export const takePayment = (d: Day, id: string): Day => ({ ...d, payments: d.payments.filter((p) => p.id !== id) });
/** Money out never opens a finished day; money in, a count or a sale does. */
export const reopensFor = (kind: PayKind) => !DRAWER_KINDS.includes(kind);

/** Puts a Store Close on the day. A figure changed by hand is kept; the rest take what the Store Close says. */
export function acceptClose(d: Day, c: Day): Day {
  const figures = { ...d.figures };
  (Object.keys(FIELD_NAMES) as Field[]).forEach((k) => {
    const mine = d.figures[k], close = c.figures[k].close;
    if (close === null) return;
    const byHand = mine.value !== null && mine.value !== mine.close && !(mine.close === null && mine.value === 0);
    figures[k] = { value: byHand ? mine.value : close, close };
  });
  return {
    ...d, figures, closeAt: c.closeAt, closePdf: c.closePdf, olderCloses: d.closeAt ? [{ ...d, olderCloses: [], newer: null, finished: [] }, ...d.olderCloses] : d.olderCloses, singlesTax: c.singlesTax, merchandiseOff: c.merchandiseOff, salesReviewed: false, newer: null,
    departments: c.departments.map((x) => { const mine = d.departments.find((y) => y.name === x.name); return mine?.close && (mine.sales !== mine.close.sales || mine.items !== mine.close.items) ? { ...x, sales: mine.sales, items: mine.items } : x; }),
    grades: c.grades.map((x) => { const mine = d.grades.find((y) => y.name === x.name); return mine?.close && (mine.gross !== mine.close.gross || mine.gallons !== mine.close.gallons) ? { ...x, gross: mine.gross, gallons: mine.gallons } : x; }),
    chargeList: d.chargeList.length ? d.chargeList : c.chargeList,
    payments: [...d.payments, ...c.payments.filter((p) => !d.payments.some((x) => x.name === p.name && x.amount === p.amount))],
  };
}

/* Made-up names the boxes offer */

export const VENDORS: [name: string, by: PaidBy][] = [['Sample Bread', 'Cash'], ['Sample Dairy', 'EFT'], ['Sample Foods', 'Check'], ['Sample Ice', 'Cash'], ['Sample Snacks', 'Cash'], ['Sample Tobacco', 'EFT'], ['Sample Restaurant Supply and Equipment Company', 'Check']];
export const STORE_EXPENSES = ['Window Cleaning', 'Postage', 'Trash Bags'];
/** What each owed before the first sample day. */
export const EMPLOYEES: Record<string, number> = { 'Employee A': 0, 'Employee B': 120, 'Employee C': 60, 'Employee D': 0 };
export const CUSTOMERS: Record<string, number> = { 'Customer A': 612.4, 'Customer B': 401.9, 'Customer C': 188.25, 'Customer D': 96.75 };
