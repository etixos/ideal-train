import { useEffect, useMemo, useState } from 'react';
import { Chk, Choose, DateBox, Facts, Field, Fit, Form, Key, NoteText, Open, Table, Under, Words, asNumber, typed, wrong, type Box, type Question } from './parts';
import { CUSTOMERS, DRAWER_KINDS, EMPLOYEES, EXPENSE_KINDS, FIELD_NAMES, KIND_NAMES, MONEY_IN, STORE_EXPENSES, VENDORS, cents, dayName, dollars, live, money, putPayment, reopensFor, setFigure, takePayment, type Day, type Field as FieldKey, type PaidBy, type PayKind, type Payment } from './model';
import { keyOf, useReport, type Openers } from './state';

/* Payments, in and out: one form for all of them, wherever it starts, and what each reads when it is open. */

type FigureKind = `fig:${FieldKey}`;
type Kind = PayKind | FigureKind;
type Section = 'revenue' | 'expenses' | 'payments' | 'deposit';
const isFigure = (k: Kind): k is FigureKind => k.startsWith('fig:');
const figureOf = (k: FigureKind) => keyOf(k) as FieldKey;
/** Day figures the plus on Revenue can start while they stand at zero. */
const FIGURES: FieldKey[] = ['network', 'charges', 'payouts', 'driveOff', 'certificates', 'loyalty', 'settlement'];
const kindName = (k: Kind) => (isFigure(k) ? FIELD_NAMES[figureOf(k)] : KIND_NAMES[k]);
const offered = (d: Day, s: Section): Kind[] => (s === 'expenses' ? EXPENSE_KINDS : s === 'payments' ? ['account'] : s === 'deposit' ? ['storeCheck', 'otherCheck', 'account', 'vendor', 'repayment', 'cashIn'] : [...DRAWER_KINDS, ...FIGURES.filter((f) => d.figures[f].value === 0).map((f): Kind => `fig:${f}`)]);
const STARTS: Record<Section, Kind> = { revenue: 'vendor', expenses: 'vendor', payments: 'account', deposit: 'storeCheck' };
const addTitle = (k: Kind, s: Section) => `Add ${k === 'vendor' || k === 'expense' ? (s === 'expenses' ? 'Expense' : 'Payout') : k === 'loan' ? 'Loan' : k === 'storeCheck' || k === 'otherCheck' ? 'Check' : kindName(k)}`;
const nameWord = (k: PayKind) => (k === 'vendor' ? 'Vendor' : k === 'account' ? 'Customer' : ['payroll', 'loan', 'repayment'].includes(k) ? 'Employee' : k === 'storeCheck' || k === 'otherCheck' ? 'From' : 'Name');
const onlyCheck = (k: PayKind) => k === 'storeCheck' || k === 'otherCheck';
const ways = (k: PayKind): PaidBy[] => (k === 'vendor' || k === 'expense' || k === 'account' ? ['Cash', 'EFT', 'Check'] : ['Cash', 'Check']);
const isIn = (k: PayKind) => MONEY_IN.includes(k);

/** The newest thing this name was paid with, on any day; what is known of the vendor when it never was. */
function lastPaid(days: Record<string, Day>, name: string): PaidBy | undefined {
  for (const id of Object.keys(days).sort().reverse()) {
    const p = days[id].payments.find((x) => x.name === name && EXPENSE_KINDS.includes(x.kind));
    if (p) return p.by;
  }
  return VENDORS.find(([n]) => n === name)?.[1];
}
/** What a customer or an employee owes without this payment. */
export function owes(days: Record<string, Day>, name: string, but?: string): number | null {
  const start = CUSTOMERS[name] ?? EMPLOYEES[name];
  if (start === undefined) return null;
  const mine = Object.values(days).flatMap(live).filter((p) => p.name === name && p.id !== but);
  return cents(start + mine.reduce((n, p) => n + (p.kind === 'loan' ? p.amount : p.kind === 'account' || p.kind === 'repayment' ? -p.amount : 0), 0));
}
/** Where a saved payment stands on the page: its line, and itself inside it. */
function landing(d: Day, p: Payment): string[] {
  if (EXPENSE_KINDS.includes(p.kind) || p.kind === 'account') return [`pay:${p.id}`];
  if (DRAWER_KINDS.includes(p.kind)) return live(d).some((x) => x.kind === p.kind && x.id !== p.id) ? [`out:${p.kind}`, `pay:${p.id}`] : [`out:${p.kind}`];
  return [p.by === 'Check' ? 'dep:checks' : 'dep:cash', `pay:${p.id}`];
}

function PayForm({ section, was }: { section: Section; was?: Payment }) {
  const r = useReport(), d = r.day;
  const [kind, setKind] = useState<Kind>(was?.kind ?? STARTS[section]);
  const [by, setBy] = useState<PaidBy>(was?.by ?? 'Cash');
  const [touched, setTouched] = useState(!!was);
  const first = useMemo(() => ({ name: was && !was.unassigned ? was.name : '', amount: was ? typed(was.amount) : '', checkNo: was?.checkNo ?? '', invoiceNo: was?.invoiceNo ?? '', note: was?.note ?? '', dayNote: d.note }), []); // eslint-disable-line
  const [v, setV] = useState<Record<string, string>>(first);
  const [date, setDate] = useState(d.id);
  const [papers, setPapers] = useState(was?.papers ?? []);
  const [tried, setTried] = useState(false);
  const [question, setQuestion] = useState<'delete' | 'error' | 'number' | 'same' | 'customer' | null>(null);
  const [why, setWhy] = useState('');
  const [whyTried, setWhyTried] = useState(false);

  const pay = isFigure(kind) ? null : kind;
  const byNow: PaidBy = pay && onlyCheck(pay) ? 'Check' : by;
  const set = (k: string) => (x: string) => setV((y) => ({ ...y, [k]: x }));
  const names = pay === 'vendor' ? VENDORS.map(([n]) => n) : pay === 'expense' ? STORE_EXPENSES : pay === 'account' ? Object.keys(CUSTOMERS) : pay && ['payroll', 'loan', 'repayment'].includes(pay) ? Object.keys(EMPLOYEES) : undefined;
  const boxes: Record<string, Box> = {
    name: { key: 'name', name: pay ? nameWord(pay) : '', kind: 'text', value: '', full: true, names, check: (x) => (pay === 'account' && x.trim() && !(x.trim() in CUSTOMERS) ? 'No customer by that name' : pay && ['payroll', 'loan', 'repayment'].includes(pay) && x.trim() && !(x.trim() in EMPLOYEES) ? 'No employee by that name' : pay && onlyCheck(pay) && x.trim() in CUSTOMERS ? 'A customer’s check is an Account Payment' : null) },
    amount: { key: 'amount', name: 'Amount', kind: isFigure(kind) && ['loyalty', 'settlement'].includes(figureOf(kind)) ? 'signed' : 'money', value: '', full: isFigure(kind), check: (x) => (asNumber(x) === 0 ? (isFigure(kind) ? 'Needed' : 'More than zero') : null) },
    checkNo: { key: 'checkNo', name: pay === 'account' && byNow === 'EFT' ? 'Reference' : 'Check No.', kind: 'text', value: '', optional: (!!pay && onlyCheck(pay)) || byNow === 'EFT' },
    invoiceNo: { key: 'invoiceNo', name: 'Invoice No.', kind: 'text', value: '', optional: true, first: true },
    note: { key: 'note', name: 'Note', kind: 'text', value: '', optional: true, full: true },
    dayNote: { key: 'dayNote', name: "Day's Note", kind: 'note', value: '', full: true, check: (x) => (x.trim() ? null : 'Needed') },
  };
  const spends = !!pay && EXPENSE_KINDS.includes(pay);
  const shown = isFigure(kind)
    ? ['amount', ...(kind === 'fig:settlement' ? ['dayNote'] : [])]
    : ['name', 'amount', ...(byNow === 'Check' || (kind === 'account' && byNow === 'EFT') ? ['checkNo'] : []), ...(kind === 'vendor' || kind === 'expense' ? ['invoiceNo'] : []), ...(spends || ['loan', 'repayment', 'atm', 'other', 'cashIn'].includes(kind) ? ['note'] : [])];
  const errors = Object.fromEntries(shown.map((k) => [k, wrong(boxes[k], v[k], v)]));
  const field = (k: string, auto = false) => shown.includes(k) && <Field key={`${k}${k === 'name' ? pay : ''}`} box={boxes[k]} value={v[k]} autoFocus={auto} error={tried ? errors[k] : null} onChange={set(k)} onPick={k === 'name' ? named : undefined} onLeave={k === 'name' ? () => named(v.name.trim()) : undefined} />;
  /** Expenses starts at how that name was paid last, until he picks one himself. */
  function named(n: string) {
    if (touched || section !== 'expenses' || !pay || !EXPENSE_KINDS.includes(pay)) return;
    const last = lastPaid(r.days, n);
    if (last && ways(pay).includes(last)) setBy(last);
  }

  const amount = asNumber(v.amount), name = v.name.trim();
  const moves = spends && date !== d.id, to = r.dayOf(date);
  const now: Payment | null = pay && {
    ...(was ?? { id: `n${Date.now().toString(36)}`, from: 'typed' }), kind: pay, name, by: byNow, amount: cents(amount ?? 0), confirmed: true,
    checkNo: shown.includes('checkNo') ? v.checkNo.trim() || undefined : undefined, invoiceNo: shown.includes('invoiceNo') ? v.invoiceNo.trim() || undefined : undefined,
    note: shown.includes('note') ? v.note.trim() || undefined : undefined, papers: papers.length ? papers : undefined, unassigned: undefined,
    began: was?.began ?? (was?.from === 'register' && pay === 'payroll' && was.kind !== 'payroll' ? { kind: was.kind, name: was.name } : undefined),
  };
  const dirty = kind !== (was?.kind ?? STARTS[section]) || by !== (was?.by ?? 'Cash') || date !== d.id || papers.length !== (was?.papers?.length ?? 0) || Object.keys(first).some((k) => v[k] !== first[k as keyof typeof first]);

  // The new line stands in the list and fills in as he types.
  useEffect(() => {
    if (was) return;
    const place = isFigure(kind) ? 'revenue' : EXPENSE_KINDS.includes(kind) ? 'expenses' : kind === 'account' ? 'payments' : isIn(kind) ? 'deposit' : 'revenue';
    r.setGhost({ section: place, name: isFigure(kind) ? kindName(kind) : name || addTitle(kind, section).replace('Add', 'New'), tag: pay && place !== 'revenue' ? byNow : undefined, near: isFigure(kind) ? kind : place === 'revenue' ? `out:${kind}` : place === 'deposit' ? (byNow === 'Check' ? 'dep:checks' : 'dep:cash') : kind });
  }, [kind, name, byNow]); // eslint-disable-line
  useEffect(() => () => r.setGhost(null), []); // eslint-disable-line

  const taken = () => {
    if (!now) return null;
    const others = live(to).filter((p) => p.id !== was?.id);
    if (now.by === 'Check' && now.checkNo && !isIn(now.kind) && now.checkNo !== was?.checkNo && Object.values(r.days).flatMap(live).some((p) => p.id !== was?.id && !isIn(p.kind) && p.by === 'Check' && p.checkNo === now.checkNo)) return 'number' as const;
    if (now.kind === 'account' && now.name !== was?.name && others.some((p) => p.kind === 'account' && p.name === now.name)) return 'customer' as const;
    if ((now.name !== was?.name || now.amount !== was?.amount || moves) && others.some((p) => isIn(p.kind) === isIn(now.kind) && p.name.toLowerCase() === now.name.toLowerCase() && p.amount === now.amount)) return 'same' as const;
    return null;
  };
  const write = (sure: boolean): boolean => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) { setQuestion(null); return false; }
    if (was && !dirty) { r.endEdit(); return true; }
    if (isFigure(kind)) {
      const f = figureOf(kind);
      r.save(`${FIELD_NAMES[f]}, ${money(amount)}`, (x) => ({ ...setFigure(x, f, amount!), ...(f === 'settlement' ? { note: v.dayNote.trim() } : {}) }), { path: [kind] });
      return true;
    }
    if (!now) return false;
    const ask = sure ? null : taken();
    setQuestion(ask);
    if (ask) return false;
    const reopen = reopensFor(now.kind) || (!!was && reopensFor(was.kind));
    // Changed by hand, a register check waits for a yes again.
    const p: Payment = was?.from === 'register' ? { ...now, confirmed: isIn(now.kind) && now.by === 'Check' ? false : was.confirmed } : now;
    const what = !was ? `${p.name} added, ${money(p.amount)}` : p.amount !== was.amount ? `${p.name}, ${money(was.amount)} to ${money(p.amount)}` : p.name !== was.name ? `${was.name} changed to ${p.name}, ${money(p.amount)}` : `${p.name} changed`;
    if (moves && was) r.save(`${was.name}, ${money(was.amount)}, moved to ${dayName(date)}`, (x) => takePayment(x, was.id), { reopen, stay: true });
    r.save(moves && was ? `${p.name} moved from ${dayName(d.id)}, ${money(p.amount)}` : what, (x) => putPayment(x, p), { reopen, dayId: date, path: moves ? [`saved:${date}|${p.id}`] : landing(d, p) });
    return true;
  };
  const remove = () => was && r.save(`${was.name} deleted, ${money(was.amount)}`, (x) => takePayment(x, was.id), { reopen: reopensFor(was.kind), path: r.path.slice(0, -1) });
  const markError = () => {
    setWhyTried(true);
    if (was && why.trim()) r.save(`${was.name} marked as error, ${money(was.amount)}`, (x) => putPayment(x, { ...was, error: why.trim() }), { reopen: reopensFor(was.kind) });
  };
  const keep = () => setQuestion(null);
  // The page just caught a likely mistake, so the main key is the one that goes back to it. It stands where Save stood.
  const three = (words: string): Question => ({ words, keys: [{ label: was ? 'Discard Edit' : "Don't Add", act: () => r.endEdit() }, { label: was ? 'Save Anyway' : 'Add Anyway', act: () => write(true) }, { label: 'Keep Editing', act: keep, blue: true }] });
  const asks: Question | null = question === 'delete' ? { words: `Delete ${dollars(was!.amount)}?`, keys: [{ label: 'Keep', act: keep }, { label: 'Delete', act: remove, danger: true }] }
    : question === 'error' ? { words: 'Why', box: { value: why, onChange: setWhy, onEnter: markError, error: whyTried && !why.trim() ? 'Needed' : null }, keys: [{ label: 'Keep', act: keep }, { label: 'Mark as Error', act: markError, danger: true }] }
      : question === 'number' ? three(`CHK ${now!.checkNo} already used`)
        : question === 'customer' ? three(`${name} already paid ${dollars(live(to).find((p) => p.kind === 'account' && p.name === name && p.id !== was?.id)?.amount)}`)
          : question === 'same' ? three(`Already on ${dayName(date)}`) : null;

  const choices = was ? (EXPENSE_KINDS.includes(was.kind) ? EXPENSE_KINDS : onlyCheck(was.kind) ? (['storeCheck', 'otherCheck'] as Kind[]) : []) : offered(d, section);
  const debt = pay && ['loan', 'repayment', 'account'].includes(pay) ? owes(r.days, name, was?.id) : null;
  const papersKey = papers.length ? <Key on="foot" onClick={() => setPapers([])}>Remove</Key> : <Key on="foot" onClick={() => setPapers(['Receipt'])}>Attach PDF</Key>;
  return (
    <Form
      title={was ? `${was.unassigned ? 'Assign' : 'Edit'} ${was.name}` : addTitle(kind, section)} dirty={dirty} onSave={() => write(false)} question={asks} onKeep={keep}
      reopens={isFigure(kind) || reopensFor(kind) || (!!was && reopensFor(was.kind))} finished={d.isFinished || (moves && to.isFinished)}
      beside={moves ? dayName(date) : undefined}
      start={was && (was.from !== 'register' ? <Key on="foot" danger onClick={() => setQuestion('delete')}>Delete</Key>
        : was.began && was.kind === 'payroll' ? <Key on="foot" onClick={() => r.save(`${was.name} put back to ${was.began!.name}`, (x) => putPayment(x, { ...was, ...was.began!, began: undefined }), { reopen: false })}>Restore Payout</Key>
          : <Key on="foot" danger onClick={() => { setWhyTried(false); setQuestion('error'); }}>Mark as Error</Key>)}
    >
      <div className="rep-boxes">
        {choices.length > 1 && <Choose name="Type" full options={choices.map((k) => ({ value: k, label: kindName(k) }))} value={kind} onChange={(k) => {
          setKind(k);
          setQuestion(null);
          if (!isFigure(k) && (!ways(k).includes(by) || (k === 'payroll' && !touched))) setBy('Cash');
          if (k === 'atm' && !v.name.trim()) set('name')(KIND_NAMES.atm);
          else if (kind === 'atm' && v.name === KIND_NAMES.atm) set('name')('');
        }} />}
        {field('name', true)}
        {pay && !onlyCheck(pay) && <Choose name="Paid By" options={ways(pay).map((x) => ({ value: x, label: x }))} value={by} onChange={(x) => { setBy(x); setTouched(true); }} />}
        {field('amount', isFigure(kind))}
        {/* Check No. comes and goes, so it stands last in its row: no box already there moves. */}
        {spends && <DateBox name="Date" value={date} onChange={setDate} />}
        {field('checkNo')}
        {field('invoiceNo')}
        {(kind === 'vendor' || kind === 'expense') && <div className="rep-field"><span className="rep-field__name">Receipt</span>{papersKey}</div>}
        {field('note')}
        {field('dayNote')}
      </div>
      {debt !== null && <Under rows={[['Owes Now', money(debt)], ['Owes After', money(cents(debt + (kind === 'loan' ? 1 : -1) * (amount ?? 0)))]]} />}
    </Form>
  );
}

function NewForm({ id }: { id: string }) {
  const k = keyOf(id);
  return k === 'note' ? <NoteForm /> : <PayForm section={k as Section} />;
}
function EditForm({ id }: { id: string }) {
  const { day } = useReport(), p = day.payments.find((x) => x.id === keyOf(id));
  return p ? <PayForm section={EXPENSE_KINDS.includes(p.kind) ? 'expenses' : p.kind === 'account' ? 'payments' : isIn(p.kind) ? 'deposit' : 'revenue'} was={p} /> : null;
}

function PaymentView({ id }: { id: string }) {
  const r = useReport(), p = r.day.payments.find((x) => x.id === keyOf(id));
  if (!p) return null;
  // A customer's cash is money in the count; only what waits has a Confirm.
  const agrees = !p.error && p.from === 'register' && (EXPENSE_KINDS.includes(p.kind) || p.by === 'Check') && !r.day.isFinished;
  const keys = p.error
    ? <Key onClick={() => r.save(`${p.name} restored, ${money(p.amount)}`, (d) => putPayment(d, { ...p, error: undefined }), { reopen: reopensFor(p.kind) })}>{r.day.isFinished && reopensFor(p.kind) ? 'Reopen and Restore' : 'Restore'}</Key>
    : agrees && <Key onClick={() => r.confirm([p.id], !p.confirmed)}>{p.confirmed ? 'Undo Confirm' : 'Confirm'}</Key>;
  return (
    <Open id={id} amount={dollars(p.amount)} about={KIND_NAMES[p.kind]} keys={keys} look={p.from === 'accounts' && <Key onClick={() => r.into(`page:account|${p.name}`)}>Open in Accounts</Key>}>
      <Words rows={[
        { name: 'Paid By', value: p.by },
        ...(p.by === 'Check' || p.checkNo ? [{ name: p.by === 'EFT' ? 'Reference' : 'Check No.', value: p.checkNo ? <span className="rep-mono">{p.checkNo}</span> : '–' }] : []),
        ...(p.invoiceNo ? [{ name: 'Invoice No.', value: <span className="rep-mono">{p.invoiceNo}</span> }] : []),
        ...(p.error ? [{ name: 'Marked as Error', value: p.error }] : []),
        ...(p.note ? [{ name: 'Note', value: p.note }] : []),
        ...(p.papers ?? []).map((x) => ({ name: x, value: <Key onClick={() => r.into(`page:paper|${p.id}|${x}`)}>Open PDF</Key> })),
      ]} />
    </Open>
  );
}
export const Quiet = ({ children }: { children: string }) => <span className="rep-quiet">{children}</span>;
export function PaymentTable({ list, title }: { list: Payment[]; title?: string }) {
  const r = useReport();
  return (
    <Table title={title} cols={[{ head: 'Name' }, { head: 'Paid By', width: 64 }, { head: '', width: 88 }, { head: 'Amount', num: true, width: 88 }]}
      rows={list.map((p) => ({ key: p.id, struck: !!p.error, open: () => r.into(`pay:${p.id}`), cells: [<span key="n" className="rep-named"><Fit>{p.name}</Fit>{p.by === 'Check' && <Chk no={p.checkNo} />}</span>, p.by, p.error ? <Quiet>Error</Quiet> : p.unassigned ? <Quiet>Not assigned</Quiet> : !p.confirmed ? <Quiet>Not confirmed</Quiet> : '', money(p.amount)] }))} />
  );
}

/** Saved to another day: he stays on this one, and can go there. */
function SavedView({ id }: { id: string }) {
  const r = useReport(), [date, pay] = keyOf(id).split('|'), there = r.dayOf(date), p = there.payments.find((x) => x.id === pay);
  return <Open id={id} look={p && <Key onClick={() => r.goTo(date, landing(there, p))}>View</Key>}>{p && <Facts rows={[{ name: p.name, value: money(p.amount) }]} />}</Open>;
}

function NoteView({ id }: { id: string }) {
  const { day } = useReport();
  return <Open id={id}><NoteText>{day.note || '–'}</NoteText></Open>;
}
function NoteForm() {
  const r = useReport(), was = r.day.note;
  const [text, setText] = useState(was);
  const [tried, setTried] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!was) r.setGhost({ section: 'notes', name: text.trim() || "New Day's Note" }); }, [text]); // eslint-disable-line
  useEffect(() => () => r.setGhost(null), []); // eslint-disable-line
  const save = () => {
    setTried(true);
    if (!text.trim()) return false;
    if (text === was) { r.endEdit(); return true; }
    r.save(was ? "Day's Note changed" : "Day's Note added", (d) => ({ ...d, note: text.trim() }), { path: ['note:day'] });
    return true;
  };
  const remove = () => r.save("Day's Note deleted", (d) => ({ ...d, note: '' }), { path: [] });
  return (
    <Form
      title={was ? "Edit Day's Note" : "Add Day's Note"} dirty={text !== was} onSave={save} onKeep={() => setSure(false)}
      question={sure ? { words: "Delete Day's Note?", keys: [{ label: 'Keep', act: () => setSure(false) }, { label: 'Delete', act: remove, danger: true }] } : null}
      start={was ? <Key on="foot" danger onClick={() => setSure(true)}>Delete</Key> : undefined}
    >
      <div className="rep-boxes"><Field autoFocus box={{ name: "Day's Note", kind: 'note', full: true }} value={text} error={tried && !text.trim() ? 'Needed' : null} onChange={setText} /></div>
    </Form>
  );
}

export const payOpeners: Openers = {
  pay: { title: (d, k) => d.payments.find((p) => p.id === k)?.name ?? '', View: PaymentView, Form: EditForm, fixed: (d, k) => { const p = d.payments.find((x) => x.id === k); return !p || !!p.error || p.from === 'accounts'; }, empty: (d, k) => !!d.payments.find((p) => p.id === k)?.unassigned },
  new: { title: () => 'Add', View: () => null, Form: NewForm, empty: () => true },
  saved: { title: (_, k) => `Saved to ${dayName(k.split('|')[0])}`, View: SavedView },
  note: { title: () => "Day's Note", View: NoteView, Form: NoteForm },
};
