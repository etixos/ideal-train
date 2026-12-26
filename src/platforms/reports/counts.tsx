import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DateBox, Facts, Field, Form, Key, Open, Segments, Sides, Table, asNumber, typed, wrong, type Box } from './parts';
import { BILLS, MONEY_IN, OTHER_MONEY, cashReceipts, cents, checksIn, countOf, dayName, dollars, hasTally, money, now, putPayment, recountDiffers, sums, tallyTotal, waiting, type Count, type Day, type Field as FieldKey, type Lotto, type Payment, type Tally, type Tank } from './model';
import { Quiet } from './pay';
import { keyOf, useReport, type Openers } from './state';

/* Counting: the deposit, the change drawer, the tanks and the lottery slip. The bill rows are one part, used by both counts. */

type Mode = 'qty' | 'std' | 'amt';
const nameOf = (n: number) => OTHER_MONEY.find(([x]) => x === n)?.[1] ?? `$${n}`;
const penny = (n: number) => Math.round(n * 100);

/** What is typed in a count, as it stands: the boxes, how he counts, and what they come to. */
function useTally(start: Tally | null, needsAll: boolean) {
  const [mode, setModeNow] = useState<Mode>(start?.amount !== undefined ? 'amt' : 'qty');
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(start?.bills ?? {}).map(([b, n]) => [b, String(n)])));
  const [amount, setAmount] = useState(start?.amount !== undefined ? typed(start.amount) : '');
  const [low, setLow] = useState(false);
  const [other, setOther] = useState(() => Object.keys(start?.bills ?? {}).some((b) => !BILLS.includes(Number(b) as 1)));
  const one = (b: number): { n: number | null; error: string | null } => {
    const t = (text[b] ?? '').trim();
    if (!t) return { n: null, error: null };
    const error = wrong({ key: 'b', name: '', kind: mode === 'std' ? 'money' : 'whole', value: '' }, t, {});
    if (error) return { n: null, error };
    if (mode !== 'std') return { n: asNumber(t), error: null };
    const worth = penny(asNumber(t)!);
    return worth % penny(b) ? { n: null, error: `Not even in ${nameOf(b)}s` } : { n: worth / penny(b), error: null };
  };
  const rows: number[] = [...(low ? [...BILLS].reverse() : BILLS), ...(other ? OTHER_MONEY.map(([b]) => b) : [])];
  const bills: Record<number, number> = Object.fromEntries(rows.map((b) => [b, one(b).n]).filter(([, n]) => n !== null));
  const tally: Tally = mode === 'amt' ? { bills: {}, amount: asNumber(amount) ?? undefined } : { bills };
  const errors: Record<string, string | null> = mode === 'amt'
    ? { amount: wrong({ key: 'a', name: '', kind: 'money', value: '' }, amount, {}) }
    : Object.fromEntries(rows.map((b) => [b, one(b).error ?? (needsAll && BILLS.includes(b as 1) && one(b).n === null ? 'Needed' : null)]));
  const setMode = (m: Mode) => {
    // The same count said another way: how many turns into dollars, and back.
    if (mode !== 'amt' && m !== 'amt' && m !== mode) setText(Object.fromEntries(rows.flatMap((b) => { const n = one(b).n; return n === null ? (text[b] ? [[b, text[b]]] : []) : [[b, m === 'std' ? typed(cents(n * b)) : String(n)]]; })));
    if (m === 'amt' && !amount && Object.keys(bills).length) setAmount(typed(tallyTotal({ bills })));
    if (mode === 'amt' && m === 'std') setText(Object.fromEntries(Object.entries(text).map(([b, t]) => [b, asNumber(t) === null ? t : typed(cents(asNumber(t)! * Number(b)))])));
    setModeNow(m);
  };
  return { mode, setMode, text, setText, amount, setAmount, low, setLow, other, setOther, rows, one, tally, errors, blank: !hasTally(tally), stamp: `${mode} ${amount} ${JSON.stringify(bills)}` };
}
function Bills({ t, tried, total, modes, look }: { t: ReturnType<typeof useTally>; tried: boolean; total?: string; modes: { value: Mode; label: string }[]; look?: ReactNode }) {
  return { head: (
    <div className="rep-count__head">
      <Segments name="Count By" options={modes} value={t.mode} onChange={t.setMode} />
      {t.mode !== 'amt' && <Key onClick={() => t.setLow(!t.low)}>{t.low ? 'Highest First' : 'Lowest First'}</Key>}
      <span className="rep-open__about" />
      {look}
    </div>
  ), body: (
    <div className="rep-count__bills" key={`${t.mode === 'amt'}`}>
      {total && <h4 className="rep-small">{total}</h4>}
      {t.mode === 'amt'
        ? <Field side autoFocus box={{ name: 'Total', kind: 'money' }} value={t.amount} error={tried ? t.errors.amount : null} onChange={t.setAmount} />
        : t.rows.map((b, i) => (
          <div key={b} className="rep-bill">
            <Field side autoFocus={i === 0} box={{ name: nameOf(b), kind: t.mode === 'std' ? 'money' : 'whole' }} value={t.text[b] ?? ''} error={t.one(b).error && (tried || t.mode === 'qty') ? t.one(b).error : tried ? t.errors[b] : null} onChange={(x) => t.setText({ ...t.text, [b]: x })} />
            <span className="is-num">{t.one(b).n === null ? '' : money(cents(b * t.one(b).n!))}</span>
          </div>
        ))}
      {t.mode !== 'amt' && !t.other && <div className="rep-count__other"><Key onClick={() => t.setOther(true)}>Other Bills and Coins</Key></div>}
      {total && <div className="rep-count__sum"><span>{total}</span><span>{money(t.blank ? null : tallyTotal(t.tally))}</span></div>}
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
  const t = useTally(d[field], false);
  const [tried, setTried] = useState(false);
  const register = fromRegister(d), others = checksIn(d).filter((p) => p.from !== 'register');
  const waits = register.filter((p) => p.by === 'Check' && !p.confirmed);
  const [picked, setPicked] = useState<string | null>(waits[0]?.id ?? null);
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<Payment | null>(null);
  const s = sums(d), start = useMemo(() => t.stamp, []); // eslint-disable-line
  // What is typed stays, wherever he goes. On a finished day nothing is kept until he says to open it again.
  const kept = !d.isFinished;
  useEffect(() => { if (kept && t.stamp !== start) r.keep((x) => ({ ...x, [field]: t.blank ? null : t.tally })); }, [t.stamp]); // eslint-disable-line
  const save = () => {
    setTried(true);
    if (t.blank || Object.values(t.errors).some(Boolean)) return false;
    const cash = tallyTotal(t.tally), count: Count = { ...t.tally, cash, at: now() };
    r.save(`Cash ${again ? 'recounted' : 'counted'}, ${money(cash)}`, (x) => {
      const clear = { countDraft: null, recountDraft: null };
      // A second count that differs stands beside the first until a third one settles it.
      if (x.count && !x.recount && x.count.cash !== cash) return { ...x, ...clear, recount: count };
      return { ...x, ...clear, count, recount: null };
    });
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
  const bills = Bills({ t, tried, total: 'Cash', modes: [{ value: 'qty', label: 'Qty' }, { value: 'std', label: 'Std' }, { value: 'amt', label: 'Amt' }], look: <Key onClick={() => r.into('past:all')}>Past Counts</Key> });
  const cashNow = t.blank ? null : tallyTotal(t.tally);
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
          <h4 className="rep-small">From Register</h4>
          {!register.length && <div className="rep-line">–</div>}
          {register.map((p) => {
            const on = picked === p.id, waitsNow = p.by === 'Check' && !p.confirmed;
            return (
              <div key={p.id} className={`rep-in${on ? ' is-on' : ''}`}>
                <button type="button" className="rep-in__line" aria-pressed={on} onClick={() => setPicked(on ? null : p.id)}>
                  <span>{p.name}{p.by === 'Cash' ? <span className="rep-tag">Cash</span> : !on && p.checkNo ? <span className="rep-mono rep-line__check">CHK {p.checkNo}</span> : null}</span><span>{money(p.amount)}</span>
                </button>
                {!on && waitsNow && <span className="rep-in__waits"><Quiet>Not confirmed</Quiet></span>}
                {on && (
                  <div className="rep-in__keys">
                    {p.by === 'Check' && <Field side box={{ name: 'Check No.', kind: 'text' }} value={numbers[p.id] ?? p.checkNo ?? ''} onChange={(x) => setNumbers({ ...numbers, [p.id]: x })} />}
                    <Key onClick={() => setRemoving(p)}>Remove</Key>
                    {(waitsNow || (p.by === 'Check' && (numbers[p.id] ?? p.checkNo ?? '') !== (p.checkNo ?? ''))) && <Key onClick={() => confirm(p)}>Confirm</Key>}
                  </div>
                )}
              </div>
            );
          })}
          {others.length > 0 && <Table title="Added" cols={[{ head: '' }, { head: '', num: true, width: 80 }]} rows={others.map((p) => ({ key: p.id, cells: [<span key="n">{p.name}{p.checkNo && <span className="rep-mono rep-line__check"> CHK {p.checkNo}</span>}</span>, money(p.amount)] }))} />}
          <div className="rep-count__sum"><span>Checks</span><span>{money(s.checks)}</span></div>
        </div>
      </div>
      {tried && t.blank && !Object.values(t.errors).some(Boolean) && <em className="rep-why" role="alert">Nothing counted</em>}
    </Form>
  );
}
function DepositView({ id }: { id: string }) {
  const r = useReport(), d = r.day, s = sums(d);
  const checks = checksIn(d), waits = waiting(checks), cash = cashReceipts(d), gone = d.payments.filter((p) => p.error && MONEY_IN.includes(p.kind) && p.by !== 'EFT');
  const agree = d.isFinished || !(d.count || checks.length) ? null
    : waits ? <Key onClick={() => r.agree('checks')}>Confirm Checks</Key>
      : checks.some((p) => p.from === 'register') ? <Key onClick={() => r.confirm(checks.filter((p) => p.from === 'register').map((p) => p.id), false)}>Undo Confirm</Key>
        : !checks.length ? (d.noChecks ? <Key onClick={() => r.save('Checks not confirmed', (x) => ({ ...x, noChecks: false }))}>Undo Confirm</Key> : <Key onClick={() => r.agree('noChecks')}>No Checks</Key>) : null;
  return (
    <Open id={id} title="Deposit" amount={dollars(s.deposit)} keys={agree} wide>
      {recountDiffers(d) && <Facts title="Recount Differs" rows={[{ name: 'First Count', value: money(d.count!.cash) }, { name: 'Recount', value: money(d.recount!.cash) }, { name: 'Off', value: money(cents(d.recount!.cash - d.count!.cash)) }]} />}
      <Sides>
        <div className="rep-stack">
          <Facts title="Cash" rows={[
            { name: 'Sales Cash', value: money(s.salesCash) },
            ...cash.map((p) => ({ name: p.name, value: money(p.amount), open: () => r.into(`pay:${p.id}`) })),
            ...(s.centsKept ? [{ name: 'Cents Retained', value: money(s.centsKept) }] : []),
            { name: 'Cash', value: money(s.cash), strong: true },
          ]} />
          <Table title="Checks" cols={[{ head: '' }, { head: '', width: 96 }, { head: '', num: true, width: 72 }]}
            rows={[...checks, ...gone].map((p) => ({ key: p.id, struck: !!p.error, open: () => r.into(`pay:${p.id}`), cells: [p.name, p.error ? <Quiet>Error</Quiet> : p.confirmed ? p.checkNo ? <span className="rep-mono">CHK {p.checkNo}</span> : '' : <Quiet>Not confirmed</Quiet>, money(p.amount)] }))}
            total={['Checks', '', checks.length || d.noChecks || d.count ? money(s.checks) : '–']} />
          <Facts title="Bank" rows={[{ name: 'Deposited', value: d.depositedOn ? dayName(d.depositedOn) : '–', open: r.viewOnly ? undefined : () => r.into('bank:date') }]} />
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
    <Form title="Deposited" dirty={date !== was} onSave={save} start={was ? <Key on="foot" onClick={() => r.save('Deposited date cleared', (d) => ({ ...d, depositedOn: null }), { path: up })}>Clear Date</Key> : undefined}>
      <div className="rep-boxes"><DateBox name="Date" value={date} onChange={setDate} /></div>
    </Form>
  );
}

/* Past counts */

interface Past { key: string; kind: string; day: string; tally: Tally; total: number }
const pastOf = (days: Record<string, Day>): Past[] => Object.keys(days).sort().reverse().flatMap((id) => {
  const d = days[id], list: Past[] = [];
  if (d.count) list.push({ key: `${id}/dep`, kind: 'Deposit', day: id, tally: d.count, total: d.count.cash });
  if (d.recount) list.push({ key: `${id}/again`, kind: 'Recount', day: id, tally: d.recount, total: d.recount.cash });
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
  const t = useTally(null, true);
  const [tried, setTried] = useState(false);
  const [start] = useState(t.stamp);
  const save = () => {
    setTried(true);
    if (Object.values(t.errors).some(Boolean)) return false;
    r.save(`Change Drawer counted, ${money(tallyTotal(t.tally))}`, (x) => ({ ...x, drawer: t.tally.bills }));
    return true;
  };
  const bills = Bills({ t, tried, modes: [{ value: 'qty', label: 'Qty' }, { value: 'std', label: 'Std' }], look: <Key onClick={() => r.into('past:all')}>Past Counts</Key> });
  return (
    <Form title={d.drawer ? 'Recount Change Drawer' : 'Count Change Drawer'} stuck dirty={t.stamp !== start} onSave={save} beside={<span className="rep-foot__total"><span>Total</span><b>{dollars(t.blank ? null : tallyTotal(t.tally))}</b></span>}>
      {bills.head}
      <div className="rep-count is-one">{bills.body}</div>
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
const read = (d: Day) => d.tanks.some((t) => t.reading !== null);
function CountForm({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id);
  if (k === 'drawer') return <DrawerForm />;
  if (k === 'lotto') return <ColumnForm title={d.lotto ? 'Edit Lotto Report' : 'Lotto Report'} boxes={LOTTO.map(([key, name]) => ({ key, name, kind: 'money', value: d.lotto ? typed(d.lotto[key]) : '' }))} onSave={(v) => r.save('Lotto Report entered', (x) => ({ ...x, lotto: v as unknown as Lotto }))} />;
  return (
    <ColumnForm
      title={read(d) ? 'Edit Tank Readings' : 'Tank Readings'} boxes={TANKS.map((name) => { const n = d.tanks.find((t) => t.name === name)?.reading ?? null; return { key: name, name, kind: 'gallons', value: n === null ? '' : money(n, Number.isInteger(n) ? 0 : 2) }; })}
      onSave={(v) => r.save('Tank Readings entered', (x) => ({ ...x, tanks: TANKS.map((name) => ({ name, reading: v[name], book: x.tanks.find((t) => t.name === name)?.book ?? null })) }))}
    />
  );
}
function CountView({ id }: { id: string }) {
  const r = useReport(), d = r.day, k = keyOf(id);
  if (k === 'tanks') return <Open id={id} about={read(d) ? 'Gallons' : undefined} amount={read(d) ? undefined : '–'}>{read(d) && <Table cols={[{ head: 'Tank' }, { head: 'Reading', num: true, width: 96, mono: true }, { head: 'Book', num: true, width: 96, mono: true }, { head: 'Off', num: true, width: 72, mono: true }]} rows={d.tanks.map((t) => ({ key: t.name, cells: [t.name, money(t.reading, 0), money(t.book, 0), t.reading === null || t.book === null ? '–' : money(t.reading - t.book, 0)] }))} />}</Open>;
  if (k === 'lotto') {
    const l = d.lotto, f = (x: FieldKey) => d.figures[x].value;
    const rows = l ? [['Draw Games', f('draw'), cents(l.drawSales - l.drawCredits)], ['Payouts', f('payouts'), cents(l.drawPayouts + l.scratchPayouts)]] as [string, number | null, number][] : [];
    return <Open id={id} amount={l ? undefined : '–'}>
      {l && <Table cols={[{ head: 'Lottery' }, { head: 'Register', num: true, width: 96 }, { head: 'Report', num: true, width: 96 }, { head: 'Off', num: true, width: 72 }]} rows={rows.map(([n, reg, rep]) => ({ key: n, cells: [n, money(reg), money(rep), reg === null ? '–' : money(cents(rep - reg))] }))} />}
      {l && <Facts title="On the Slip" rows={LOTTO.map(([key, name]) => ({ name, value: money(l[key]) }))} />}
    </Open>;
  }
  return <Open id={id} amount={d.drawer ? dollars(tallyTotal({ bills: d.drawer })) : '–'} look={d.drawer && <Key onClick={() => r.into('page:slip')}>Print</Key>}>{d.drawer && <BillsTable tally={{ bills: d.drawer }} />}</Open>;
}

const COUNTS: Record<string, string> = { tanks: 'Tank Readings', lotto: 'Lotto Report', drawer: 'Change Drawer' };
export const countOpeners: Openers = {
  dep: { title: () => 'Deposit', View: DepositView, Form: DepositForm, empty: (d) => !d.count || hasTally(d.recountDraft), word: (d) => (d.count ? 'Recount' : 'Count') },
  bank: { title: () => 'Deposited', View: DepositView, Form: BankForm, empty: () => true },
  past: { title: (_, k) => (k === 'all' ? 'Past Counts' : k.startsWith('till/') ? k.replace('till/', 'Till ') : k.endsWith('/drawer') ? 'Change Drawer' : k.endsWith('/again') ? 'Recount' : 'Deposit'), View: PastView },
  count: { title: (_, k) => COUNTS[k], View: CountView, Form: CountForm, empty: (d, k) => (k === 'tanks' ? !read(d) : k === 'lotto' ? !d.lotto : !d.drawer), word: (_, k) => (k === 'drawer' ? 'Recount' : 'Edit') },
};
