import { FIELD_NAMES, KIND_NAMES, EXPENSE_KINDS, checksIn, expensesOf, gradeSales, hasTally, live, money, shortWord, sums, unassigned, unverified, waiting, type Day, type Field, type PayKind, type Payment } from './model';

/**
 * The day as one list of lines. The page at rest and the list beside an open line both draw this same list, so a line has one
 * name, one figure and one place. A line's `ref` is also what opens it.
 */
export type AddTo = 'revenue' | 'expenses' | 'payments' | 'deposit' | 'note';
export interface Row {
  ref: string;
  kind: 'group' | 'heads' | 'line' | 'total' | 'final';
  name: string;
  value?: string;
  gallons?: string;
  /** How it was paid, in its own column. */
  tag?: string;
  /** What kind of expense, beside its name. */
  sort?: string;
  check?: string;
  /** What waits, said quietly: Not confirmed. */
  words?: string;
  struck?: boolean;
  strong?: boolean;
  red?: boolean;
  /** The first line of a group: a little room above it. */
  top?: boolean;
}
export type Agree = 'expenses' | 'noExpenses' | 'checks' | 'noChecks';
export interface Section { id: string; name: string; side: 'left' | 'right'; add?: AddTo; rows: Row[]; agree?: { what: Agree; label: string }; start?: boolean; text?: string }

interface Part { ref: string; name: string; n: number | null; words?: string; gallons?: number; always?: boolean }
/** A group: its name, its lines, its Total. A group of one is just the line; a group with nothing in yet is its own line. */
function group(ref: string, name: string, parts: Part[], total: number | null, heads = false, gallons?: number | null): Row[] {
  const shown = parts.filter((p) => p.always || p.n === null || p.n !== 0);
  const line = (p: Part, extra: Partial<Row> = {}): Row => ({ ref: p.ref, kind: 'line', name: p.name, value: money(p.n), words: p.words, gallons: p.gallons === undefined ? undefined : money(p.gallons), ...extra });
  if (!shown.length || shown.every((p) => p.n === null)) return [{ ref, kind: 'line', name, value: money(shown.length ? null : total), top: true }];
  if (shown.length === 1) return [line(shown[0], { top: true })];
  return [
    { ref: `${ref}/name`, kind: 'group', name, top: true },
    ...(heads ? [{ ref: `${ref}/heads`, kind: 'heads', name: '' } as Row] : []),
    ...shown.map((p) => line(p)),
    { ref, kind: 'total', name: 'Total', value: money(total), gallons: gallons === undefined || gallons === null ? undefined : money(gallons) },
  ];
}
export function payRow(p: Payment, sort?: string): Row {
  return { ref: `pay:${p.id}`, kind: 'line', name: p.name, value: money(p.amount), tag: p.by, sort, check: p.by === 'Check' && p.checkNo ? p.checkNo : undefined, words: p.error ? 'Error' : p.confirmed ? undefined : 'Not confirmed', struck: !!p.error };
}

/** `order`: the departments' order while a line is open, so nothing moves under him while he types. */
export function dayLines(d: Day, order?: string[]): Section[] {
  const s = sums(d);
  const f = (k: Field) => d.figures[k].value;
  const fig = (k: Field, words?: string): Part => ({ ref: `fig:${k}`, name: FIELD_NAMES[k], n: f(k), words });
  const departments = [...d.departments].sort((a, b) => (order ? order.indexOf(a.name) - order.indexOf(b.name) : b.sales - a.sales));
  const taxOff = d.figures.tax.close !== null && f('tax') !== null ? Math.round((f('tax')! - d.figures.tax.close) * 100) / 100 : 0;
  const started = d.departments.length > 0 || Object.values(d.figures).some((x) => x.value);

  const sales: Row[] = [
    ...(d.departments.length ? group('total:merchandise', 'Merchandise', [...departments.map((x): Part => ({ ref: `dept:${x.name}`, name: x.name, n: x.sales, always: true })), { ref: 'diff:merchandise', name: 'Store Close Difference', n: d.merchandiseOff }], s.merchandise) : [{ ref: 'total:merchandise', kind: 'line', name: 'Merchandise', value: money(s.merchandise), top: true } as Row]),
    ...group('total:lottery', 'Lottery', [fig('draw'), fig('scratch')], s.lottery),
    ...(d.singlesTax ? group('total:tax', 'Tax', [{ ref: 'fig:tax', name: 'Tax', n: Math.round(((d.figures.tax.close ?? 0) - d.singlesTax) * 100) / 100 }, { ref: 'fig:singles', name: 'Singles Tax', n: d.singlesTax }, { ref: 'diff:tax', name: 'Store Close Difference', n: taxOff }], s.tax) : [{ ref: 'fig:tax', kind: 'line', name: 'Tax', value: money(s.tax), top: true } as Row]),
    ...(d.grades.length ? group('total:fuel', 'Fuel', d.grades.map((g): Part => ({ ref: `grade:${g.name}`, name: g.name, n: gradeSales(g), gallons: g.gallons, always: true })), s.fuel, true, s.gallons) : [{ ref: 'total:fuel', kind: 'line', name: 'Fuel', value: money(s.fuel), top: true } as Row]),
    ...(s.salesOff ? [{ ref: 'diff:sales', kind: 'line', name: 'Store Close Difference', value: money(s.salesOff), top: true } as Row] : []),
    { ref: 'total:sales', kind: 'final', name: 'Total Sales', value: s.sales === null ? '–' : `$${money(s.sales)}` },
  ];

  const loose = [unassigned(d) && `${unassigned(d)} not assigned`, unverified(d) && `${unverified(d)} not verified`].filter(Boolean).join(', ');
  const outs: Part[] = ([['vendor', 'Vendor Payouts'], ['expense', 'Store Expenses'], ['payroll', 'Payroll'], ['loan', 'Loans'], ['atm', 'ATM Funding'], ['other', 'Other']] as const).map(([k, name]) => {
    // One paid by check moves nothing here, but it was paid: its line stays, and says so.
    const checks = live(d).filter((p) => p.kind === k && p.by !== 'Cash' && !EXPENSE_KINDS.includes(k)).length;
    return { ref: `out:${k}`, name, n: s.out[k], words: checks ? `${checks} by check` : undefined, always: checks > 0 };
  });
  const revenue: Row[] = [
    ...group('total:takenIn', 'Taken In', [{ ref: 'dep:sales', name: 'Sales Cash', n: s.salesCash, always: true }, { ref: 'dep:store', name: 'Store Checks', n: s.storeChecks }, fig('network'), fig('charges', loose || undefined)], s.takenIn),
    ...group('total:paidOut', 'Paid From the Drawer', [fig('payouts'), ...outs, fig('driveOff')], s.paidOut),
    ...group('total:adjustments', 'Adjustments', [fig('certificates'), fig('loyalty'), fig('rounding'), fig('settlement')], s.adjustments),
    { ref: 'total:revenue', kind: 'final', name: 'Total Revenue', value: s.revenue === null ? '–' : `$${money(s.revenue)}` },
    { ref: 'rev:sales', kind: 'line', name: 'Total Sales', value: money(s.sales), top: true },
    { ref: 'total:short', kind: 'line', name: shortWord(s.short), value: s.short === null ? '–' : money(Math.abs(s.short)), strong: true, red: s.short !== null && s.short < 0 },
  ];

  const spent = d.payments.filter((p) => ['vendor', 'expense', 'payroll'].includes(p.kind));
  const sorts = (k: PayKind) => (k !== 'vendor' && spent.some((p) => p.kind !== k) && spent.filter((p) => p.kind === k).length === 1 ? (k === 'expense' ? 'Store Expense' : KIND_NAMES[k]) : undefined);
  const listed = [...spent].sort((a, b) => ['vendor', 'expense', 'payroll'].indexOf(a.kind) - ['vendor', 'expense', 'payroll'].indexOf(b.kind));
  const accounts = d.payments.filter((p) => p.kind === 'account');
  const checks = checksIn(d);
  const expensesKnown = expensesOf(d).length > 0 || d.noExpenses;
  const words = (n: number) => (n ? `${n} not confirmed` : undefined);

  return [
    { id: 'sales', name: 'Sales', side: 'left', rows: sales, start: !d.closeAt && (!started || Object.values(d.figures).some((x) => x.value === null)) },
    { id: 'revenue', name: 'Revenue', side: 'right', add: 'revenue', rows: revenue },
    {
      id: 'expenses', name: 'Expenses', side: 'right', add: 'expenses',
      rows: [...listed.map((p) => payRow(p, sorts(p.kind))), { ref: 'total:expenses', kind: 'total', name: 'Total', value: expensesKnown ? money(s.expenses) : '–' }],
      agree: waiting(expensesOf(d)) ? { what: 'expenses', label: 'Confirm All' } : !expensesKnown ? { what: 'noExpenses', label: 'No Expenses' } : undefined,
    },
    { id: 'payments', name: 'Account Payments', side: 'right', add: 'payments', rows: [...accounts.map((p) => ({ ...payRow({ ...p, confirmed: true }), ...(p.unassigned && !p.error ? { words: 'Not assigned' } : {}) })), { ref: 'total:payments', kind: 'total', name: 'Total', value: accounts.length || d.closeAt || started ? money(s.accountPayments) : '–' }] },
    {
      id: 'deposit', name: 'Deposit', side: 'right', add: 'deposit',
      rows: [
        { ref: 'dep:cash', kind: 'line', name: 'Cash', value: money(s.cash), words: !d.count && hasTally(d.countDraft) ? 'Count started' : hasTally(d.recountDraft) ? 'Recount started' : undefined },
        { ref: 'dep:checks', kind: 'line', name: 'Checks', value: checks.length || d.noChecks || d.count ? money(s.checks) : '–', words: words(waiting(checks)) },
        { ref: 'total:deposit', kind: 'total', name: 'Total', value: money(s.deposit) },
      ],
      agree: waiting(checks) ? { what: 'checks', label: 'Confirm Checks' } : d.count && !checks.length && !d.noChecks ? { what: 'noChecks', label: 'No Checks' } : undefined,
    },
    {
      id: 'counts', name: 'Counts', side: 'right',
      rows: [
        { ref: 'count:tanks', kind: 'line', name: 'Tank Readings', value: d.tanks.some((t) => t.reading !== null) ? 'Entered' : '–' },
        { ref: 'count:lotto', kind: 'line', name: 'Lotto Report', value: d.lotto ? 'Entered' : '–' },
        { ref: 'count:drawer', kind: 'line', name: 'Change Drawer', value: d.drawer ? money(Object.entries(d.drawer).reduce((n, [b, q]) => n + Number(b) * q, 0)) : '–' },
      ],
    },
    { id: 'notes', name: 'Notes', side: 'right', add: d.note ? undefined : 'note', rows: d.note ? [{ ref: 'note:day', kind: 'line', name: d.note }] : [] },
    ...(d.closeAt || d.changes.length ? [{
      id: 'history', name: 'History', side: 'right' as const,
      rows: [
        ...(d.closeAt ? [{ ref: 'history:close', kind: 'line', name: 'Store Close', value: d.closeAt } as Row] : []),
        ...(d.newer ? [{ ref: 'import:close', kind: 'line', name: 'Newer Store Close', value: d.newer.closeAt! } as Row] : []),
        ...(d.changes.length ? [{ ref: 'history:changes', kind: 'line', name: 'Changes', value: String(d.changes.length) } as Row] : []),
        ...(d.finished.length ? [{ ref: 'history:finished', kind: 'line', name: 'Finished', value: d.finished[d.finished.length - 1].at } as Row] : []),
        ...(d.late.length ? [{ ref: 'history:late', kind: 'line', name: 'Changes After Finish', value: String(d.late.length) } as Row] : []),
      ],
    }] : []),
  ];
}
export const opensRow = (r: Row) => r.kind === 'line' || r.kind === 'total' || r.kind === 'final';
