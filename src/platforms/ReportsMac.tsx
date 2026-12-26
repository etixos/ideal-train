import { BookOpen, Calendar, ChevronLeft, ChevronRight, Clock, Fuel, PanelLeft, PanelRight, Receipt, Share, Truck, Users, ClipboardList } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { fmtNum, fmtPct } from '../data/format';
import { Button, Icon, IconButton, Menu, NavHeading, NavItem, SearchField, SegmentedControl, Sidebar, TextInput, cx } from '../ui';
import { DAYS, gallonsOf, sum, sumGroups, withCount, type Day, type Group, type Line, type Tab } from './reportsDay';

/** Reports' Daily Report in a standard Mac window: pages and days at the left, the day in the middle, the inspector at the right. */

const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'sales', label: 'Sales' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'expenses', label: 'Expenses' },
];
const plain = (n: number | null) => (n === null ? '–' : n < 0 ? `−${fmtNum(-n, 2)}` : fmtNum(n, 2));
const dollars = (n: number | null) => (n === null ? '–' : `$${fmtNum(n, 2)}`);

const MENUS: Record<string, string[]> = {
  Reports: ['About Reports', '—', 'Settings…', '—', 'Quit Reports'],
  File: ['Export PDF…', 'Print…', '—', 'Close Window'],
  Edit: ['Undo', 'Redo', '—', 'Copy', 'Select All'],
  View: ['Overview', 'Sales', 'Revenue', 'Expenses', '—', 'Show Sidebar', 'Show Inspector'],
  Day: ['Previous Day', 'Next Day', '—', 'Count Deposit…'],
  Window: ['Minimize', 'Zoom'],
  Help: ['Reports Help'],
};
const KEYS: Record<string, string> = { 'Settings…': '⌘,', 'Quit Reports': '⌘Q', 'Print…': '⌘P', 'Close Window': '⌘W', Undo: '⌘Z', Redo: '⇧⌘Z', Copy: '⌘C', 'Select All': '⌘A', Overview: '⌘1', Sales: '⌘2', Revenue: '⌘3', Expenses: '⌘4', 'Show Sidebar': '⌃⌘S', 'Show Inspector': '⌥⌘I', 'Previous Day': '⌘[', 'Next Day': '⌘]', Minimize: '⌘M' };

export function ReportsMacSim() {
  const [menu, setMenu] = useState<string | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [inspector, setInspector] = useState(true);
  const [tab, setTab] = useState<Tab>('overview');
  const [index, setIndex] = useState(1);
  const [picked, setPicked] = useState<string | null>(null);
  const [counting, setCounting] = useState(false);
  const [query, setQuery] = useState('');
  /** What was counted or finished in this preview; it lasts until the page is left. */
  const [done, setDone] = useState<Record<string, { state: Day['state']; cash?: number }>>({});
  const days = DAYS.map((x) => withCount(x, done[x.id]));
  const d = days[index];
  const go = (i: number) => {
    if (i < 0 || i >= DAYS.length) return;
    setIndex(i);
    setPicked(null);
    setCounting(false);
  };
  const act: Record<string, (() => void) | undefined> = {
    Overview: () => setTab('overview'),
    Sales: () => setTab('sales'),
    Revenue: () => setTab('revenue'),
    Expenses: () => setTab('expenses'),
    'Show Sidebar': () => setSidebar((x) => !x),
    'Show Inspector': () => setInspector((x) => !x),
    'Previous Day': index < DAYS.length - 1 ? () => go(index + 1) : undefined,
    'Next Day': index > 0 ? () => go(index - 1) : undefined,
    'Count Deposit…': d.state === 'open' ? () => setCounting(true) : undefined,
  };
  const shown = (l: Line) => !query || l.name.toLowerCase().includes(query.trim().toLowerCase());
  const row = (l: Line) => <Row key={l.id} line={l} on={picked === l.id} dim={!shown(l)} onPick={() => { setPicked(l.id); setInspector(true); }} />;

  return (
    <div className="rep-desktop" onMouseLeave={() => setMenu(null)}>
      <div className="rep-menubar">
        <span style={{ fontSize: 15, padding: '0 8px' }} aria-hidden>●</span>
        {Object.keys(MENUS).map((m, i) => (
          <div key={m} style={{ position: 'relative' }}>
            <button type="button" className={cx('rep-menubar__item', menu === m && 'is-open')} style={{ fontWeight: i === 0 ? 700 : 400 }} onClick={() => setMenu(menu === m ? null : m)} onMouseEnter={() => menu && setMenu(m)}>
              {m}
            </button>
            {menu === m && <Menu onClose={() => setMenu(null)} items={MENUS[m].map((it) => (it === '—' ? { type: 'separator' as const } : { label: it, shortcut: KEYS[it], disabled: !act[it], onSelect: () => act[it]?.() }))} />}
          </div>
        ))}
        <div className="spacer" />
        <span style={{ fontSize: 12 }}>Tue Dec 22 9:41 AM</span>
      </div>
      <div style={{ padding: 24 }}>
        <div className="mac-window rep-window">
          <div className="rep-toolbar">
            <span className="mac-lights" aria-hidden>
              <span style={{ background: '#E0605A' }} />
              <span style={{ background: '#E5B53F' }} />
              <span style={{ background: '#67B954' }} />
            </span>
            <IconButton icon={PanelLeft} label="Toggle sidebar" size="sm" onClick={() => setSidebar((x) => !x)} />
            <IconButton icon={ChevronLeft} label="Previous day" size="sm" disabled={index === DAYS.length - 1} onClick={() => go(index + 1)} />
            <IconButton icon={ChevronRight} label="Next day" size="sm" disabled={index === 0} onClick={() => go(index - 1)} />
            <div className="rep-title">
              <div style={{ fontWeight: 700, fontSize: 13 }}>{d.long}</div>
              <div className="c-secondary" style={{ fontSize: 11 }}>{d.state === 'open' ? 'Deposit not counted' : d.state === 'counted' ? 'Ready to finish' : 'Finished'}</div>
            </div>
            <div className="spacer" />
            <SegmentedControl size="sm" value={tab} onChange={setTab} options={TABS} aria-label="Daily report view" />
            <div className="spacer" />
            <SearchField size="sm" value={query} onChange={setQuery} style={{ width: 130 }} />
            <IconButton icon={Share} label="Share" size="sm" />
            {d.state !== 'finished' && (
              <Button size="sm" variant="primary" onClick={d.state === 'open' ? () => setCounting(true) : () => setDone({ ...done, [d.id]: { ...done[d.id], state: 'finished' } })}>
                {d.state === 'open' ? 'Count Deposit' : 'Finish'}
              </Button>
            )}
            <IconButton icon={PanelRight} label="Toggle inspector" size="sm" selected={inspector} onClick={() => setInspector((x) => !x)} />
          </div>
          <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
            {sidebar && (
              <Sidebar style={{ width: 196, background: 'color-mix(in srgb, var(--nav-sidebar-bg) 88%, transparent)' }}>
                <NavItem icon={Calendar} label="Today" />
                <NavItem icon={ClipboardList} label="Daily Reports" selected />
                <NavItem icon={Receipt} label="Expenses" />
                <NavItem icon={Clock} label="Payroll" />
                <NavItem icon={Users} label="Accounts" />
                <NavItem icon={Fuel} label="Fuel" />
                <NavItem icon={BookOpen} label="Journal" />
                <NavHeading>December</NavHeading>
                {days.map((x, i) => (
                  <button key={x.id} type="button" className={cx('rep-day', i === index && 'is-on')} aria-current={i === index} onClick={() => go(i)}>
                    <span className="spacer">{x.short}</span>
                    <span className="c-secondary">{x.state === 'finished' ? 'Finished' : x.state === 'counted' ? 'Counted' : 'Open'}</span>
                  </button>
                ))}
              </Sidebar>
            )}
            <div className="rep-content">
              {tab === 'overview' ? <Overview d={d} row={row} /> : <Ledger d={d} tab={tab} row={row} picked={picked} />}
            </div>
            {inspector && <Inspector d={d} picked={picked} />}
            {counting && <CountSheet onClose={() => setCounting(false)} onSave={(cash) => { setDone({ ...done, [d.id]: { state: 'counted', cash } }); setCounting(false); }} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ line: l, on, dim, onPick }: { line: Line; on: boolean; dim: boolean; onPick: () => void }) {
  return (
    <button type="button" className={cx('rep-row', on && 'is-on')} style={dim ? { opacity: 0.35 } : undefined} aria-pressed={on} onClick={onPick}>
      <span className="spacer truncate">{l.name}</span>
      {l.how && <span className="c-secondary rep-row__how">{l.how}</span>}
      {l.gallons !== undefined && <span className="rep-gal">{fmtNum(l.gallons, 2)}</span>}
      <span className="t-num rep-row__amount">{plain(l.amount)}</span>
    </button>
  );
}
const Total = ({ value, gallons }: { value: number | null; gallons?: number }) => (
  <div className="rep-total">
    <span className="spacer">Total</span>
    {gallons !== undefined && <span className="rep-gal">{fmtNum(gallons, 2)}</span>}
    <span className="t-num rep-row__amount">{plain(value)}</span>
  </div>
);
const Final = ({ label, value }: { label: string; value: number | null }) => (
  <div className="rep-final">
    <span className="spacer">{label}</span>
    <span className="t-num">{dollars(value)}</span>
  </div>
);
function GroupBlock({ g, row }: { g: Group; row: (l: Line) => ReactNode }) {
  const fuel = g.id === 'Fuel';
  return (
    <section className="rep-group">
      <h4 className="rep-group__name">
        <span className="spacer">{g.id}</span>
        {fuel && <span className="c-secondary rep-colhead">Gallons</span>}
        {fuel && <span className="c-secondary rep-colhead rep-row__amount">Sales</span>}
      </h4>
      {g.lines.map(row)}
      <Total value={sum(g.lines)} gallons={fuel ? gallonsOf(g) : undefined} />
    </section>
  );
}
function Block({ title, lines, row }: { title: string; lines: Line[]; row: (l: Line) => ReactNode }) {
  return (
    <section className="rep-section">
      <h3 className="rep-heading">{title}</h3>
      {lines.map(row)}
      <Total value={sum(lines)} />
    </section>
  );
}
const shortOver = (d: Day) => {
  const r = sumGroups(d.revenue);
  return r === null ? null : Math.round((r - (sumGroups(d.sales) ?? 0)) * 100) / 100;
};
const shortWord = (n: number | null) => (n === null || n === 0 ? 'Short / Over' : n < 0 ? 'Short' : 'Over');

function Overview({ d, row }: { d: Day; row: (l: Line) => ReactNode }) {
  const off = shortOver(d);
  return (
    <div className="rep-columns">
      <div>
        <h3 className="rep-heading">Sales</h3>
        {d.sales.map((g) => <GroupBlock key={g.id} g={g} row={row} />)}
        <Final label="Total Sales" value={sumGroups(d.sales)} />
      </div>
      <div>
        <h3 className="rep-heading">Revenue</h3>
        {d.revenue.map((g) => <GroupBlock key={g.id} g={g} row={row} />)}
        <Final label="Total Revenue" value={sumGroups(d.revenue)} />
        <div className="rep-row rep-row--flat"><span className="spacer">Total Sales</span><span className="t-num">{plain(sumGroups(d.sales))}</span></div>
        <div className="rep-row rep-row--flat" style={{ fontWeight: 600 }}><span className="spacer">{shortWord(off)}</span><span className={cx('t-num', off !== null && off < 0 && 'c-danger')}>{plain(off === null ? null : Math.abs(off))}</span></div>
        {d.state !== 'open' && <Block title="Deposit" lines={d.deposit} row={row} />}
        <Block title="Expenses" lines={d.expenses} row={row} />
        <Block title="Account Payments" lines={d.payments} row={row} />
      </div>
    </div>
  );
}
/** One tab as a single full-width list. */
function Ledger({ d, tab, row }: { d: Day; tab: Tab; row: (l: Line) => ReactNode; picked: string | null }) {
  if (tab === 'expenses') return <div className="rep-single"><h3 className="rep-heading">Expenses</h3>{d.expenses.map(row)}<Final label="Total Expenses" value={sum(d.expenses)} /></div>;
  const groups = tab === 'sales' ? d.sales : d.revenue;
  return (
    <div className="rep-single">
      <h3 className="rep-heading">{tab === 'sales' ? 'Sales' : 'Revenue'}</h3>
      {groups.map((g) => <GroupBlock key={g.id} g={g} row={row} />)}
      <Final label={tab === 'sales' ? 'Total Sales' : 'Total Revenue'} value={sumGroups(groups)} />
    </div>
  );
}

function Inspector({ d, picked }: { d: Day; picked: string | null }) {
  const off = shortOver(d);
  const groups: Group[] = [...d.sales, ...d.revenue, { id: 'Deposit', lines: d.deposit }, { id: 'Expenses', lines: d.expenses }, { id: 'Account Payments', lines: d.payments }];
  const group = groups.find((g) => g.lines.some((l) => l.id === picked));
  const line = group?.lines.find((l) => l.id === picked);
  const total = group ? sum(group.lines) : null;
  return (
    <aside className="rep-inspector" aria-label="Inspector">
      <div className="t-overline c-secondary">Day</div>
      <dl className="rep-figures">
        <dt>Merchandise</dt><dd>{dollars(sum(d.sales[0].lines))}</dd>
        <dt>Total Sales</dt><dd>{dollars(sumGroups(d.sales))}</dd>
        <dt>Deposit</dt><dd>{dollars(sum(d.deposit))}</dd>
        <dt>{shortWord(off)}</dt><dd className={off !== null && off < 0 ? 'c-danger' : undefined}>{dollars(off === null ? null : Math.abs(off))}</dd>
      </dl>
      {d.delivery && (
        <div className="row row--tight rep-event"><Icon icon={Truck} size="sm" /><span className="spacer">Fuel Delivery</span><span className="rep-gal">{fmtNum(d.delivery)}</span><span className="c-secondary">gal</span></div>
      )}
      <div className="rep-inspector__rule" />
      <div className="t-overline c-secondary">Selected Line</div>
      {line && group ? (
        <>
          <div className="t-headline">{line.name}</div>
          <div className="m-dl">
            <dt>Amount</dt><dd className="t-num">{plain(line.amount)}</dd>
            <dt>Group</dt><dd>{group.id}</dd>
            {line.gallons !== undefined && <><dt>Gallons</dt><dd className="rep-gal">{fmtNum(line.gallons, 2)}</dd></>}
            {line.gallons && line.amount !== null ? <><dt>Per Gallon</dt><dd className="t-num">{fmtNum(line.amount / line.gallons, 3)}</dd></> : null}
            {line.how && <><dt>Paid By</dt><dd>{line.how}</dd></>}
            {total && line.amount !== null ? <><dt>Share of Group</dt><dd className="t-num">{fmtPct(line.amount / total)}</dd></> : null}
          </div>
        </>
      ) : (
        <p className="c-secondary" style={{ margin: 0 }}>Click any line in the report to see it here.</p>
      )}
    </aside>
  );
}

const BILLS = [100, 50, 20, 10, 5, 1];
function CountSheet({ onClose, onSave }: { onClose: () => void; onSave: (cash: number) => void }) {
  const [n, setN] = useState<Record<number, string>>({});
  const total = BILLS.reduce((s, b) => s + b * (parseInt(n[b] ?? '', 10) || 0), 0);
  return (
    <div className="rep-sheet-stage">
      <div className="m-dialog" role="dialog" aria-label="Count Deposit" style={{ width: 340, borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
        <div className="m-dialog__header"><div className="m-dialog__title" style={{ fontSize: 15 }}>Count Deposit</div></div>
        <div className="m-dialog__body stack">
          {BILLS.map((b) => (
            <div key={b} className="row">
              <span style={{ width: 50 }}>${b}</span>
              <TextInput size="sm" value={n[b] ?? ''} placeholder="0" inputMode="numeric" onChange={(v) => setN({ ...n, [b]: v.replace(/\D/g, '').slice(0, 4) })} style={{ width: 70 }} aria-label={`Number of $${b} bills`} />
              <span className="spacer" />
              <span className="t-num">{fmtNum(b * (parseInt(n[b] ?? '', 10) || 0), 2)}</span>
            </div>
          ))}
          <div className="rep-final"><span className="spacer">Total Cash</span><span className="t-num">{dollars(total)}</span></div>
        </div>
        <div className="m-dialog__footer">
          <Button size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" variant="primary" disabled={total === 0} onClick={() => onSave(total)}>Save Count</Button>
        </div>
      </div>
    </div>
  );
}
