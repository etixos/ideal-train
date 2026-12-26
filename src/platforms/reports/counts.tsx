import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Chk, DateBox, Facts, Field, Fit, Form, Key, Open, Segments, Sides, Table, Words, asNumber, typed, wrong, type Box } from './parts';
import { BILLS, MONEY_IN, OTHER_MONEY, TANK_NEAR, cashReceipts, cents, checksIn, checksKnown, countOf, dayName, dollars, hasTally, lottoOff, lottoRows, money, now, putPayment, sums, tallyTotal, tankOff, tanksOff, waiting, type Count, type Day, type Lotto, type Payment, type Tally, type Tank } from './model';
import { Quiet } from './pay';
import { keyOf, useReport, type Openers } from './state';
import { begin, nameOf, one, restate, tallyOf, wrongIn, type Mode, type Read, type Typed } from './tally';

/* Counting: the deposit, the change drawer, the tanks and the lottery slip. The bill rows are one part, used by both counts. */

/** A count's box, read: the figure in it, or what is wrong with it. */
const read: Read = (text, kind) => { const error = wrong({ key: 'b', name: '', kind, value: '' }, text, {}); return { n: error ? null : asNumber(text), error }; };

/** What is typed in a count, as it stands: the boxes, how he counts, and what they come to. */
function useTally(start: Tally | null) {
  const [t, setT] = useState<Typed>(() => begin(start));
  const [low, setLow] = useState(false);
  const [other, setOther] = useState(() => Object.keys(start?.bills ?? {}).some((b) => !BILLS.includes(Number(b) as 1)));
  // A box that is wrong stops the count from being said another way, and shows why.
  const [stopped, setStopped] = useState(false);
  const rows: number[] = [...(low ? [...BILLS].reverse() : BILLS), ...(other ? OTHER_MONEY.map(([b]) => b) : [])];
  const tally = tallyOf(t, read), blank = !hasTally(tally);
  return {
    t, low, setLow, other, setOther, rows, tally, blank, stopped, bad: wrongIn(t, read), box: (b: number) => one(t, b, read),
    amountError: t.amount.trim() ? read(t.amount, 'money').error : 'Needed',
    setMode: (m: Mode) => { const next = restate(t, m, read); setStopped(!next); if (next) setT(next); },
    setText: (b: number, x: string) => setT({ ...t, text: { ...t.text, [b]: x } }), setAmount: (x: string) => setT({ ...t, amount: x }),
    stamp: JSON.stringify(tally),
  };
}
const MODES: { value: Mode; label: string }[] = [{ value: 'qty', label: 'Quantity' }, { value: 'dollars', label: 'Dollars' }, { value: 'amount', label: 'One Amount' }];
function Bills({ c, tried, title, one: asOne, look }: { c: ReturnType<typeof useTally>; tried: boolean; title?: string; one?: boolean; look?: ReactNode }) {
  const mode = c.t.mode, shown = tried || c.stopped;
  return { head: (
    <div className="rep-count__head">
      <Segments name="Count By" options={asOne ? MODES : MODES.slice(0, 2)} value={mode} onChange={c.setMode} />
      {mode !== 'amount' && <Key onClick={() => c.setLow(!c.low)}>{c.low ? 'Highest First' : 'Lowest First'}</Key>}
      <span className="rep-open__about" />
      {look}
    </div>
  ), body: (
    <div className="rep-count__bills" key={`${mode === 'amount'}`}>
      {title && <h4 className="rep-small">{title}</h4>}
      {mode === 'amount'
        ? <Field side autoFocus box={{ name: 'One Amount', kind: 'money' }} value={c.t.amount} error={shown ? c.amountError : null} onChange={c.setAmount} />
        : c.rows.map((b, i) => (
          <div key={b} className="rep-bill">
            <Field side autoFocus={i === 0} box={{ name: nameOf(b), kind: mode === 'dollars' ? 'money' : 'whole' }} value={c.t.text[b] ?? ''} error={shown || mode === 'qty' ? c.box(b).error : null} onChange={(x) => c.setText(b, x)} />
            <span className="is-num">{c.box(b).n === null ? '' : money(cents(b * c.box(b).n!))}</span>
          </div>
        ))}
      {mode !== 'amount' && !c.other && <div className="rep-count__other"><Key onClick={() => c.setOther(true)}>Other Bills and Coins</Key></div>}
      {title && <div className="rep-table__row rep-table__total rep-count__sum"><span>Total</span><span>{money(c.blank ? null : tallyTotal(c.tally))}</span></div>}
    </div>
  ) };
}
/** A count, read back: how many of each and what they come to. */
export function BillsTable({ tally, title }: { tally: Tally; title?: string }) {
  const counted = Object.entries(tally.bills).map(([b, n]) => [Number(b), n]).filter(([, n]) => n).sort((a, b) => b[0] - a[0]);
  if (tally.amount !== undefined) return <Facts title={title} rows={[{ name: 'One Amount', value: money(tally.amount) }]} />;
  return <Table title={title} cols={[{ head: '' }, { head: '', num: true, width: 48 }, { head: '', num: true, width: 88 }]} rows={counted.map(([b, n]) => ({ key: String(b), cells: [nameOf(b), n, money(cents(b * n))] }))} />;
}

/* The deposit */

const fromRegister = (d: Day) => d.payments.filter((p) => p.from === 'register' && !p.error && MONEY_IN.includes(p.kind) && p.by !== 'EFT');
function DepositForm() {
  const r = useReport(), d = r.day, again = !!d.count, field = again ? 'recountDraft' : 'countDraft';
  const t = useTally(d[field]);
  const [tried, setTried] = useState(false);
  const register = fromRegister(d), checks = checksIn(d), received = register.filter((p) => p.by === 'Cash');
  const waits = checks.filter((p) => p.from === 'register' && !p.confirmed);
  const [picked, setPicked] = useState<string | null>(waits[0]?.id ?? null);
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<Payment | null>(null);
  const s = sums(d), start = useMemo(() => t.stamp, []); // eslint-disable-line
  // What is typed stays, wherever he goes. On a finished day nothing is kept until he says to open it again.
  const kept = !d.isFinished;
  useEffect(() => { if (kept && t.stamp !== start) r.keep((x) => ({ ...x, [field]: t.blank ? null : t.tally })); }, [t.stamp]); // eslint-disable-line
  const save = () => {
    setTried(true);
    if (t.blank || t.bad) return false;
    const cash = tallyTotal(t.tally), count: Count = { ...t.tally, cash, at: now() };
    // A recount takes the count's place at once. The one before it is kept with the past counts.
    r.save(`Cash ${again ? 'recounted' : 'counted'}, ${money(cash)}`, (x) => ({ ...x, countDraft: null, recountDraft: null, count, pastCounts: x.count ? [x.count, ...x.pastCounts] : x.pastCounts }));
    return true;
  };
  const cancel = () => {
    if (again) r.keep((x) => ({ ...x, recountDraft: null }));
    r.endEdit(again);
  };
  const confirm = (p: Payment) => {
    const no = (numbers[p.id] ?? p.checkNo ?? '').trim();
    r.save(`${p.name} confirmed, ${money(p.amount)}`, (x) => putPayment(x, { ...p, checkNo: no || undefined, confirmed: true }), { stay: true });
    setPicked(waits.find((x) => x.id !== p.id)?.id ?? null);
  };
  const remove = (p: Payment) => {
    r.save(`${p.name} removed from the deposit, ${money(p.amount)}`, (x) => putPayment(x, { ...p, error: 'Removed from the deposit' }), { stay: true });
    setRemoving(null);
  };
  const bills = Bills({ c: t, tried, title: 'Cash', one: true, look: <Key onClick={() => r.into('past:all')}>Past Counts</Key> });
  const cashNow = t.blank ? null : tallyTotal(t.tally);
  const line = (p: Payment) => {
    const on = picked === p.id, waitsNow = p.by === 'Check' && !p.confirmed, no = numbers[p.id] ?? p.checkNo ?? '';
    // The name and its amount on one line, what is said of the check under them, as in the day's own list.
    const two = !on && (!!p.checkNo || waitsNow), look = `rep-in__line${two ? ' is-two' : ''}`;
    const inside = <><span><Fit>{p.name}</Fit>{two && <span className="rep-line__second"><Chk no={p.checkNo} />{waitsNow && <Quiet>Not confirmed</Quiet>}</span>}</span><span>{money(p.amount)}</span></>;
    // One he added himself has its own line on the day; here it only counts.
    if (p.from !== 'register') return <div key={p.id} className="rep-in is-still"><div className={look}>{inside}</div></div>;
    return (
      <div key={p.id} className={`rep-in${on ? ' is-on' : ''}`}>
        <button type="button" className={look} aria-pressed={on} onClick={() => setPicked(on ? null : p.id)}>{inside}</button>
        {on && (
          <div className="rep-in__keys">
            {p.by === 'Check' && <Field side box={{ name: 'Check No.', kind: 'text' }} value={no} onChange={(x) => setNumbers({ ...numbers, [p.id]: x })} />}
            <Key onClick={() => setRemoving(p)}>Remove</Key>
            {(waitsNow || (p.by === 'Check' && no !== (p.checkNo ?? ''))) && <Key onClick={() => confirm(p)}>Confirm</Key>}
          </div>
        )}
      </div>
    );
  };
  return (
    <Form
      title={again ? 'Recount Deposit' : 'Count Deposit'} wide stuck dirty={!kept && t.stamp !== start} onSave={save} onCancel={cancel} onKeep={() => setRemoving(null)}
      question={removing ? { words: `Remove ${dollars(removing.amount)}?`, keys: [{ label: 'Keep', act: () => setRemoving(null) }, { label: 'Remove', act: () => remove(removing), danger: true }] } : null}
      beside={<span className="rep-foot__total"><span>Total</span><b>{dollars(cashNow === null ? null : cents(cashNow + s.checks))}</b></span>}
    >
      {bills.head}
      <div className="rep-count">
        {bills.body}
        <div className="rep-count__in">
          <h4 className="rep-small">Checks</h4>
          {checks.map(line)}
          <div className="rep-table__row rep-table__total rep-count__sum"><span>Total</span><span>{checksKnown(d) ? money(s.checks) : '–'}</span></div>
          {received.length > 0 && <><h4 className="rep-small rep-count__next">Cash From Register</h4>{received.map(line)}</>}
        </div>
      </div>
      {tried && t.blank && !t.bad && <em className="rep-why" role="alert">Nothing counted</em>}
    </Form>
  );
}
function DepositView({ id }: { id: string }) {
  const r = useReport(), d = r.day, s = sums(d);
  const checks = checksIn(d), waits = waiting(checks), cash = cashReceipts(d), gone = d.payments.filter((p) => p.error && MONEY_IN.includes(p.kind) && p.by !== 'EFT');
  const agree = d.isFinished || !(d.count || checks.length) ? null
    : waits ? <Key onClick={() => r.agree('checks')}>Confirm Checks</Key>
      : checks.some((p) => p.from === 'register') ? <Key onClick={() => r.confirm(checks.filter((p) => p.from === 'register').map((p) => p.id), false)}>Undo Confirm</Key>
        : !checks.length ? (d.noChecks ? <Key onClick={() => { r.agreedAt.current = performance.now(); r.save('Checks not confirmed', (x) => ({ ...x, noChecks: false })); }}>Undo Confirm</Key> : <Key onClick={() => r.agree('noChecks')}>No Checks</Key>) : null;
  return (
    <Open id={id} title="Deposit" amount={dollars(s.deposit)} keys={agree} wide>
      <Sides>
        <div className="rep-stack">
          <Facts title="Cash" rows={[
            { name: 'Sales Cash', value: money(s.salesCash) },
            ...cash.map((p) => ({ name: p.name, value: money(p.amount), open: () => r.into(`pay:${p.id}`) })),
            ...(s.centsKept ? [{ name: 'Cents Retained', value: money(s.centsKept) }] : []),
          ]} total={money(s.cash)} />
          <Table title="Checks" cols={[{ head: '' }, { head: '', width: 88 }, { head: '', num: true, width: 72 }]}
            rows={[...checks, ...gone].map((p) => ({ key: p.id, struck: !!p.error, open: () => r.into(`pay:${p.id}`), cells: [<span key="n" className="rep-named">{p.name}<Chk no={p.checkNo} /></span>, p.error ? <Quiet>Error</Quiet> : p.confirmed ? '' : <Quiet>Not confirmed</Quiet>, money(p.amount)] }))}
            total={['Total', '', checksKnown(d) ? money(s.checks) : '–']} />
          <Words title="Bank" rows={[{ name: 'Deposited', value: d.depositedOn ? dayName(d.depositedOn) : '–', open: r.viewOnly ? undefined : () => r.into('bank:date') }]} />
        </div>
        {d.count && <BillsTable title="Bills Counted" tally={d.count} />}
      </Sides>
    </Open>
  );
}
function BankForm() {
  const r = useReport(), was = r.day.depositedOn;
  const [date, setDate] = useState(was);
  const up = r.path.slice(0, -1);
  const save = () => {
    if (date === was) r.endEdit();
    else r.save(`Deposited ${dayName(date!)}`, (d) => ({ ...d, depositedOn: date }), { path: up });
    return true;
  };
  return (
    <Form title="Edit Deposited" dirty={date !== was} onSave={save} start={was ? <Key on="foot" onClick={() => r.save('Deposited date cleared', (d) => ({ ...d, depositedOn: null }), { path: up })}>Clear Date</Key> : undefined}>
      <div className="rep-boxes"><DateBox name="Date" value={date} onChange={setDate} /></div>
    </Form>
  );
}

/* Past counts */

interface Past { key: string; kind: string; day: string; tally: Tally; total: number }
const pastOf = (days: Record<string, Day>): Past[] => Object.keys(days).sort().reverse().flatMap((id) => {
  const d = days[id], list: Past[] = [];
  if (d.count) list.push({ key: `${id}/dep`, kind: 'Deposit', day: id, tally: d.count, total: d.count.cash });
  d.pastCounts.forEach((c, i) => list.push({ key: `${id}/before${i}`, kind: 'Deposit, Recounted', day: id, tally: c, total: c.cash }));
  if (d.drawer) list.push({ key: `${id}/drawer`, kind: 'Change Drawer', day: id, tally: { bills: d.drawer }, total: tallyTotal({ bills: d.drawer }) });
  return list;
});
const TILLS: Past[] = [{ key: 'till/1', kind: 'Till 1', day: '2026-12-17', tally: { bills: { 20: 2, 10: 4, 5: 8, 1: 30 } }, total: 150 }, { key: 'till/2', kind: 'Till 2', day: '2026-12-17', tally: { bills: { 20: 2, 10: 5, 5: 6, 1: 30 } }, total: 150 }];
function PastView({ id }: { id: string }) {
  const r = useReport(), k = keyOf(id), all = [...pastOf(r.days), ...TILLS], p = all.find((x) => x.key === k);
  if (p) return <Open id={id} amount={dollars(p.total)} about={dayName(p.day)}><BillsTable tally={p.tally} /></Open>;
  return <Open id={id} about={countOf(all.length, 'count')}><Table cols={[{ head: 'Count' }, { head: 'Day', width: 96 }, { head: 'Amount', num: true, width: 96 }]} rows={all.map((x) => ({ key: x.key, open: () => r.into(`past:${x.key}`), cells: [x.kind, dayName(x.day), money(x.total)] }))} /></Open>;
}

/* Change drawer */

const FULL: Record<number, number> = { 100: 0, 50: 0, 20: 5, 10: 10, 5: 20, 1: 50 };
/** What the drawer needs to be full again, in dollars. */
export const changeRequest = (drawer: Record<number, number>) => BILLS.map((b) => ({ name: `$${b}`, amount: Math.max(0, FULL[b] - (drawer[b] ?? 0)) * b })).filter((x) => x.amount);
function DrawerForm() {
  const r = useReport(), d = r.day;
  const t = useTally(null);
  const [tried, setTried] = useState(false);
  const [start] = useState(t.stamp);
  const save = () => {
    setTried(true);
    // A blank row means none of that bill, as in the deposit, once anything is counted.
    if (t.blank || t.bad) return false;
    r.save(`Change Drawer counted, ${money(tallyTotal(t.tally))}`, (x) => ({ ...x, drawer: t.tally.bills }));
    return true;
  };
  const bills = Bills({ c: t, tried, look: <Key onClick={() => r.into('past:all')}>Past Counts</Key> });
  return (
    <Form title={d.drawer ? 'Recount Change Drawer' : 'Count Change Drawer'} stuck dirty={t.stamp !== start} onSave={save} beside={<span className="rep-foot__total"><span>Total</span><b>{dollars(t.blank ? null : tallyTotal(t.tally))}</b></span>}>
      {bills.head}
      <div className="rep-count is-one">{bills.body}</div>
      {tried && t.blank && !t.bad && <em className="rep-why" role="alert">Nothing counted</em>}
    </Form>
  );
}

/* Tanks and the lottery slip */

const LOTTO: [keyof Lotto, string][] = [['drawSales', 'Draw Sales'], ['drawPayouts', 'Draw Payouts'], ['scratchPayouts', 'Scratch Payouts'], ['drawCredits', 'Draw Credits']];
const TANKS: Tank['name'][] = ['Regular', 'Super', 'Diesel'];
/** A short column of figures, every one of them needed. */
function ColumnForm({ title, boxes, onSave }: { title: string; boxes: Box[]; onSave: (v: Record<string, number>) => void }) {
  const r = useReport();
  const [first] = useState(Object.fromEntries(boxes.map((b) => [b.key, b.value])));
  const [v, setV] = useState<Record<string, string>>(first);
  const [tried, setTried] = useState(false);
  const errors = Object.fromEntries(boxes.map((b) => [b.key, wrong(b, v[b.key], v)])), dirty = boxes.some((b) => v[b.key] !== first[b.key]);
  const save = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return false;
    if (dirty) onSave(Object.fromEntries(boxes.map((b) => [b.key, asNumber(v[b.key])!]))); else r.endEdit();
    return true;
  };
  return <Form title={title} dirty={dirty} onSave={save}><div className="rep-column">{boxes.map((b, i) => <Field key={b.key} side autoFocus={i === 0} box={b} value={v[b.key]} error={tried ? errors[b.key] : null} onChange={(x) => setV({ ...v, [b.key]: x })} />)}</div></Form>;
}
const hasRead = (d: Day) => d.tanks.some((t) => t.reading !== null);
function CountForm({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id);
  if (k === 'drawer') return <DrawerForm />;
  if (k === 'lotto') return <ColumnForm title={d.lotto ? 'Edit Lotto Report' : 'Enter Lotto Report'} boxes={LOTTO.map(([key, name]) => ({ key, name, kind: 'money', value: d.lotto ? typed(d.lotto[key]) : '' }))} onSave={(v) => r.save('Lotto Report entered', (x) => ({ ...x, lotto: v as unknown as Lotto }), { read: (x) => lottoOff(x).length > 0 })} />;
  return (
    <ColumnForm
      title={hasRead(d) ? 'Edit Tank Readings' : 'Enter Tank Readings'} boxes={TANKS.map((name) => { const n = d.tanks.find((t) => t.name === name)?.reading ?? null; return { key: name, name, kind: 'gallons', value: n === null ? '' : money(n, Number.isInteger(n) ? 0 : 2) }; })}
      onSave={(v) => r.save('Tank Readings entered', (x) => ({ ...x, tanks: TANKS.map((name) => ({ name, reading: v[name], book: x.tanks.find((t) => t.name === name)?.book ?? null })) }), { read: (x) => tanksOff(x).length > 0 })}
    />
  );
}
function CountView({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id);
  if (k === 'tanks') return <Open id={id} about={hasRead(d) ? 'Gallons' : undefined} amount={hasRead(d) ? undefined : '–'}>{hasRead(d) && <Table cols={[{ head: 'Tank' }, { head: 'Reading', num: true, width: 96, mono: true }, { head: 'Book', num: true, width: 96, mono: true }, { head: 'Off', num: true, width: 72, mono: true }, { head: '', width: 16 }]} rows={d.tanks.map((t) => { const off = tankOff(t); return { key: t.name, cells: [t.name, money(t.reading, 0), money(t.book, 0), money(off, 0), off !== null && Math.abs(off) <= TANK_NEAR ? <Check key="ok" className="rep-near" size={15} strokeWidth={2.5} aria-label="Agrees" /> : ''] }; })} />}</Open>;
  if (k === 'lotto') {
    const l = d.lotto;
    // On the slip and not already said above: what was paid, and the draw sales only when credits came off them.
    const slip = LOTTO.filter(([key]) => l && l[key] && (key === 'drawPayouts' || key === 'scratchPayouts' ? l.drawPayouts && l.scratchPayouts : l.drawCredits));
    return <Open id={id} amount={l ? undefined : '–'}>
      {l && <Table cols={[{ head: 'Lottery' }, { head: 'Register', num: true, width: 96 }, { head: 'Report', num: true, width: 96 }, { head: 'Off', num: true, width: 72 }]} rows={lottoRows(d).map((x) => ({ key: x.name, cells: [x.name, money(x.register), money(x.report), money(x.off)] }))} />}
      {l && slip.length > 0 && <Facts title="On the Slip" rows={slip.map(([key, name]) => ({ name, value: money(l[key]) }))} />}
    </Open>;
  }
  return <Open id={id} amount={d.drawer ? dollars(tallyTotal({ bills: d.drawer })) : '–'} look={d.drawer && <Key onClick={() => r.into('page:slip')}>Print</Key>}>{d.drawer && <BillsTable tally={{ bills: d.drawer }} />}</Open>;
}

const COUNTS: Record<string, string> = { tanks: 'Tank Readings', lotto: 'Lotto Report', drawer: 'Change Drawer' };
export const countOpeners: Openers = {
  dep: { title: () => 'Deposit', View: DepositView, Form: DepositForm, empty: (d) => !d.count || hasTally(d.recountDraft), word: (d) => (d.count ? 'Recount' : 'Count') },
  bank: { title: () => 'Deposited', View: () => null, Form: BankForm, empty: () => true },
  past: { title: (_, k) => (k === 'all' ? 'Past Counts' : k.startsWith('till/') ? k.replace('till/', 'Till ') : k.endsWith('/drawer') ? 'Change Drawer' : k.includes('/before') ? 'Deposit, Recounted' : 'Deposit'), View: PastView },
  count: { title: (_, k) => COUNTS[k], View: CountView, Form: CountForm, empty: (d, k) => (k === 'tanks' ? !hasRead(d) : k === 'lotto' ? !d.lotto : !d.drawer), word: (_, k) => (k === 'drawer' ? 'Recount' : 'Edit') },
};
