import { BILLS, OTHER_MONEY, cents, money, tallyTotal, type Tally } from './model';

/**
 * A count while it is typed. The boxes can say how many, their dollars, or one amount; going from one to another never
 * changes what the count comes to.
 */
export type Mode = 'qty' | 'dollars' | 'amount';
export interface Typed {
  mode: Mode;
  /** What stands in each bill's box, said the way `mode` says it. */
  text: Record<number, string>;
  amount: string;
  /** The bills behind the amount, while it is still theirs. */
  held: { bills: Record<number, number>; amount: string } | null;
}
export const nameOf = (n: number) => OTHER_MONEY.find(([x]) => x === n)?.[1] ?? `$${n}`;
const ALL = [...BILLS, ...OTHER_MONEY.map(([b]) => b)];
const penny = (n: number) => Math.round(n * 100);
const show = (bills: Record<number, number>, mode: Mode) => Object.fromEntries(Object.entries(bills).map(([b, n]) => [b, mode === 'dollars' ? money(cents(n * Number(b))) : String(n)]));

export const begin = (t: Tally | null): Typed => ({ mode: t?.amount !== undefined ? 'amount' : 'qty', text: show(t?.bills ?? {}, 'qty'), amount: t?.amount !== undefined ? money(t.amount) : '', held: null });

/** How many of one bill its box says, or what is wrong with it. `read` turns a box into a figure, or says why it cannot. */
export type Read = (text: string, kind: 'money' | 'whole') => { n: number | null; error: string | null };
export function one(t: Typed, b: number, read: Read): { n: number | null; error: string | null } {
  const text = (t.text[b] ?? '').trim();
  if (!text) return { n: null, error: null };
  const got = read(text, t.mode === 'dollars' ? 'money' : 'whole');
  if (got.error || got.n === null || t.mode !== 'dollars') return got;
  return penny(got.n) % penny(b) ? { n: null, error: `Not even in ${nameOf(b)}s` } : { n: penny(got.n) / penny(b), error: null };
}
export const billsOf = (t: Typed, read: Read): Record<number, number> => Object.fromEntries(ALL.map((b) => [b, one(t, b, read).n]).filter(([, n]) => n !== null));
export const tallyOf = (t: Typed, read: Read): Tally => (t.mode === 'amount' ? { bills: {}, amount: read(t.amount, 'money').n ?? undefined } : { bills: billsOf(t, read) });
export const wrongIn = (t: Typed, read: Read): boolean => (t.mode === 'amount' ? !!t.amount.trim() && !!read(t.amount, 'money').error : ALL.some((b) => one(t, b, read).error));

/** The same count said another way; null while a box is wrong, so nothing typed is lost. */
export function restate(t: Typed, mode: Mode, read: Read): Typed | null {
  if (mode === t.mode) return t;
  if (wrongIn(t, read)) return null;
  if (t.mode === 'amount') {
    // His own amount has no bills behind it: the boxes start empty and the amount waits for him.
    const bills = t.held && t.held.amount === t.amount ? t.held.bills : null;
    return { mode, text: bills ? show(bills, mode) : {}, amount: bills ? '' : t.amount, held: null };
  }
  const bills = billsOf(t, read);
  if (mode !== 'amount') return { ...t, mode, text: show(bills, mode) };
  const amount = Object.keys(bills).length ? money(tallyTotal({ bills })) : t.amount;
  return { mode, text: {}, amount, held: Object.keys(bills).length ? { bills, amount } : null };
}
