#!/usr/bin/env python3
"""Copies the store's real figures out of the Reports app into a data file for the Back Office prototype.

    python3 tools/reports_to_backoffice.py [--start 2026-10-01] [--end YYYY-MM-DD]

What it does, in order:
  1. Copies five files from Reports' folder into a new temporary folder: reports.json, the local-accounts
     database with its -wal and -shm files, and Fuel/fuel.json. Reports' own files are only ever copied, never opened.
  2. Reads the copies and writes ~/Library/Application Support/DiamondStopBackOffice/real-data.json
     (format 3: the Back Office's data set plus `meta` with the dates, departments, grades and tanks).
  3. Deletes the temporary folder, even if something failed.

No network, no keys, no writes anywhere else. Real figures never go into the repository.
Optional: October's tank readings are built into Reports' code (TankHistory.swift). If that file is found it is read
as text for days that have no daily report; pass --reports-code to point at Reports' Sources folder.
"""
import argparse, datetime, glob, json, os, re, shutil, sqlite3, sys, tempfile

HOME = os.path.expanduser('~')
BOOKS = os.path.join(HOME, 'Library/Application Support/Diamond Stop Reports')
OUT_DIR = os.path.join(HOME, 'Library/Application Support/DiamondStopBackOffice')
FILES = ['reports.json', 'Receivables/receivables.sqlite', 'Receivables/receivables.sqlite-wal',
         'Receivables/receivables.sqlite-shm', 'Fuel/fuel.json']
TANKS = [{'id': 'Regular', 'cap': 10000}, {'id': 'Super', 'cap': 3000}, {'id': 'Diesel', 'cap': 5000}]
FUEL_GRADE_TANK = {'regular': 'Regular', 'supreme': 'Super', 'diesel': 'Diesel'}


def r2(n): return round(n + 0.0, 2)


def day_add(s, k): return (datetime.date.fromisoformat(s) + datetime.timedelta(days=k)).isoformat()


def share(grade):
    """How much of a gallon of each grade comes out of each tank (Reports, TankLog.share)."""
    n = grade.lower()
    if 'diesel' in n: return {'Diesel': 1}
    if 'ultra' in n: return {'Super': 1}
    if 'super' in n or 'prem' in n: return {'Regular': .33, 'Super': .67}
    if 'plus' in n or 'mid' in n: return {'Regular': .66, 'Super': .34}
    return {'Regular': 1}


def money(text):
    """'$1,204.10' or '-$4.00' as a number."""
    try: return float(str(text).replace('$', '').replace(',', ''))
    except ValueError: return 0.0


class Notes:
    """What did not come across, or came across as zero. Counts only, never names or amounts."""
    def __init__(self): self.items = {}
    def add(self, key, n=1): self.items[key] = self.items.get(key, 0) + n
    def report(self):
        return [f'{k}: {v}' for k, v in sorted(self.items.items())]


def copy_books(tmp):
    for rel in FILES:
        src = os.path.join(BOOKS, rel)
        if not os.path.exists(src):
            if rel.endswith(('-wal', '-shm')): continue
            sys.exit(f'Not found in Reports: {rel}')
        dst = os.path.join(tmp, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)


def tank_history(code_dir):
    """Reports' built-in tank log: {date: {tank: {start, delivered, sold, reading}}}. Read as text from its source."""
    paths = [os.path.join(code_dir, 'ReportsApp/TankHistory.swift')] if code_dir else \
        glob.glob(os.path.join(HOME, '.codex/.chatgpt-projects/*/Reports/Sources/ReportsApp/TankHistory.swift'))
    out = {}
    for p in paths:
        if not os.path.exists(p): continue
        names = {'R': 'Regular', 'S': 'Super', 'D': 'Diesel'}
        for m in re.finditer(r'^(\d{4}-\d\d-\d\d),([RSD]),([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$', open(p).read(), re.M):
            out.setdefault(m[1], {})[names[m[2]]] = {'start': float(m[3]), 'delivered': float(m[4]), 'sold': float(m[5]), 'reading': float(m[6])}
        break
    return out


def merchandise(r, lottery_names):
    """[(department, net sales)] in the store close's order."""
    if r.get('departmentEntries'):
        return [(e['name'], e.get('netSales') or 0) for e in r['departmentEntries'] if e.get('classification') == 'Merchandise']
    rows = r['imports'][-1]['rows'] if r.get('imports') else []
    return [(x['name'], money(x['values'][6])) for x in rows
            if x['section'] == 'Departments' and x['name'] not in lottery_names and len(x['values']) > 6]


def fuel(r):
    """[(grade, gallons, sales)] in the store close's order."""
    if r.get('fuelEntries'):
        return [(e['name'], e.get('gallons') or 0, e.get('sales') or 0) for e in r['fuelEntries']]
    rows = r['imports'][-1]['rows'] if r.get('imports') else []
    return [(x['name'], float(x['values'][1]), money(x['values'][2])) for x in rows if x['section'] == 'Fuel grades']


def cashier_stats(r):
    out = {'customers': 0, 'voids': 0, 'noSales': 0}
    rows = r['imports'][-1]['rows'] if r.get('imports') else []
    for x in rows:
        if x['section'] != 'Store Till Summary Cashier Statistics': continue
        m = re.match(r'(Customers|No Sales Count|Transaction Voids)\s+(\d+)', x['name'])
        if m: out[{'Customers': 'customers', 'No Sales Count': 'noSales', 'Transaction Voids': 'voids'}[m[1]]] = int(m[2])
    return out


def counted(r, counts):
    """The deposit as Reports counts it: the cash count plus every check."""
    checks = sum(c.get('amount') or 0 for c in r.get('checks') or [])
    cash = None
    q = (r.get('cash') or {}).get('quantities')
    if q:
        cash = sum(float(k) * v for k, v in q.items())
    else:
        dep = sorted((c for c in counts if c['kind'] == 'deposit' and c['businessDate'][:10] == r['businessDate'][:10]),
                     key=lambda c: c.get('countedAt') or 0)
        if dep: cash = dep[-1]['total']
    return None if cash is None else r2(cash + checks)


def convert(tmp, start, end, code_dir, notes):
    arch = json.load(open(os.path.join(tmp, 'reports.json')))
    reports = {r['businessDate'][:10]: r for r in arch['reports']}
    latest = max(reports)
    end = end or latest
    dates = []
    d = start
    while d <= end:
        dates.append(d); d = day_add(d, 1)
    lottery_names = set((arch.get('settings') or {}).get('departments') or {})
    hist = tank_history(code_dir)

    # Departments and grades in the store close's order, across the range. A name first seen on a later day goes in
    # right after the name it follows on that day's store close, so the order stays the store close's own.
    def merge(into, names):
        for i, n in enumerate(names):
            if n in into: continue
            prev = next((names[j] for j in range(i - 1, -1, -1) if names[j] in into), None)
            into.insert(into.index(prev) + 1 if prev else 0, n)
    depts, grades = [], []
    for d in dates:
        r = reports.get(d)
        if not r: continue
        merge(depts, [n for n, _ in merchandise(r, lottery_names)])
        merge(grades, [n for n, _, _ in fuel(r)])
    feeds = {}
    for g in grades:
        for t, f in share(g).items(): feeds.setdefault(t, {})[g] = f

    DAYS, PAYOUT, price_was = {}, [], {}
    for d in dates:
        r = reports.get(d)
        h = hist.get(d, {})
        x = {'depts': {n: 0 for n in depts}, 'gal': {g: 0 for g in grades}, 'price': {g: price_was.get(g, 0) for g in grades},
             'scratch': 0, 'draw': 0, 'payout': 0, 'tax': 0, 'cards': 0, 'fuelDisc': 0, 'loyalty': 0, 'driveOff': 0,
             'lt': {'draw': 0, 'paid': 0}, 'stats': {'customers': 0, 'voids': 0, 'noSales': 0}, 'status': 'Draft', 'os': 0,
             'counted': None, 'read': {}, 'water': {}, 'bank': {'taken': None, 'cleared': False}, 'src': {}, 'why': {}}
        for t in TANKS:
            x['read'][t['id']] = None; x['water'][t['id']] = 0
        if not r:
            x['missing'] = 1
            notes.add('Days with no daily report in Reports (all figures zero)')
            if h:
                x['soldTank'] = {t: v['sold'] for t, v in h.items()}
                for t, v in h.items(): x['read'][t] = v['reading']
            DAYS[d] = x
            continue
        v = r.get('values') or {}
        for n, amt in merchandise(r, lottery_names): x['depts'][n] = r2(x['depts'].get(n, 0) + amt)
        for g, gal, sales in fuel(r):
            x['gal'][g] = gal
            if gal: x['price'][g] = price_was[g] = sales / gal   # full precision, so gallons x price gives the store close's sales
            elif sales: notes.add('Fuel sales with no gallons (left out)')
        x.update(scratch=v.get('scratch') or 0, draw=v.get('draw') or 0, payout=v.get('payouts') or 0, tax=v.get('tax') or 0,
                 cards=v.get('network') or 0, fuelDisc=v.get('fuelDiscounts') or 0, loyalty=v.get('loyalty') or 0,
                 driveOff=v.get('driveOff') or 0)
        for k, label in [('certificates', 'Gift certificates (no place in Back Office)'), ('rounding', 'Rounding (no place in Back Office)'),
                         ('adjustment', 'Register adjustments (no place in Back Office)')]:
            if v.get(k): notes.add(f'Days with {label}')
        lr = r.get('lottoReport')
        x['lt'] = {'draw': lr.get('drawSales') or 0, 'paid': (lr.get('scratchPaid') or 0) + (lr.get('drawPaid') or 0)} if lr else \
                  {'draw': x['draw'], 'paid': x['payout']}
        if not lr: notes.add('Days with no lottery terminal report (terminal set equal to the register)')
        x['stats'] = cashier_stats(r)
        x['status'] = 'Verified' if r.get('state') == 'Verified' else 'Draft'
        x['counted'] = counted(r, arch.get('counts') or [])
        if x['counted'] is None: notes.add('Days with no deposit count')
        tr = r.get('tankReadings') or {}
        for t in TANKS:
            if tr.get(t['id']) is not None: x['read'][t['id']] = tr[t['id']]
            elif t['id'] in h: x['read'][t['id']] = h[t['id']]['reading']
        if r.get('bankDepositDate'): x['bank']['taken'] = r['bankDepositDate'][:10]
        else: notes.add('Days with no bank deposit date')
        for tx in r.get('transactions') or []:
            kind, method = tx.get('type'), tx.get('method')
            if kind == 'Local-account payment received':
                notes.add('Account payments taken at the register (left out: they are in Local Accounts already)')
            elif method == 'Cash' and tx.get('direction') == 'Out':
                PAYOUT.append({'id': len(PAYOUT), 'date': d, 'type': {'Other cash movement': 'Other'}.get(kind, kind),
                               'who': tx.get('description') or tx.get('person') or '', 'amt': r2(tx.get('amount') or 0), 'note': tx.get('notes') or ''})
            else:
                notes.add(f'{kind} by {method or "other"} (no place in Back Office: it has no vendor invoices)')
        DAYS[d] = x

    ACCTS, POST = accounts(tmp, start, end, notes)
    VEND, INV, DELIV = fuel_invoices(tmp, arch, start, end, notes)

    # The expected deposit as the Back Office works it out, so a verified day starts out unchanged.
    house, pay, out = {}, {}, {}
    dead = set()
    for p in POST:
        if p['kind'] == 'Reversal': dead.update([p['id'], p.get('of')])
    for p in POST:
        if p['id'] in dead: continue
        if p['kind'] == 'Charge': house[p['date']] = house.get(p['date'], 0) + p['amt']
        elif p['kind'] == 'Payment' and p['method'] in ('Cash', 'Check'): pay[p['date']] = pay.get(p['date'], 0) - p['amt']
    for o in INV:
        if o.get('paid') and o['paid']['method'] == 'Register cash': out[o['paid']['date']] = out.get(o['paid']['date'], 0) + o['amt']
    for p in PAYOUT: out[p['date']] = out.get(p['date'], 0) + p['amt']
    for d, x in DAYS.items():
        store = x['tax'] + sum(x['depts'].values())
        fuel_total = x['fuelDisc'] + sum(r2(x['gal'][g] * x['price'][g]) for g in grades)
        total = r2(store + fuel_total + x['scratch'] + x['draw'])
        x['vexp'] = r2(total - x['cards'] - x['loyalty'] - r2(house.get(d, 0)) - x['payout'] - r2(out.get(d, 0)) - x['driveOff'] + r2(pay.get(d, 0)))

    before = day_add(start, -1)
    opening = {t['id']: (hist.get(before, {}).get(t['id']) or {}).get('reading') for t in TANKS}
    if reports.get(before): opening.update({k: v for k, v in (reports[before].get('tankReadings') or {}).items() if v is not None})
    meta = {'start': start, 'today': end, 'depts': depts, 'grades': grades, 'tanks': TANKS, 'feeds': feeds,
            'open': {k: v for k, v in opening.items() if v is not None},
            'real': {'copiedAt': datetime.datetime.now().isoformat(timespec='seconds'), 'from': 'Reports', 'latest': latest}}
    return {'v': 3, 'meta': meta, 'DAYS': DAYS, 'INV': INV, 'DELIV': DELIV, 'POST': POST, 'ACCTS': ACCTS, 'VEND': VEND,
            'LOG': [], 'PAYOUT': PAYOUT, 'STORY': {}, 'IMP': {}, 'chk': 1000, 'rcpt': 900000}


def accounts(tmp, start, end, notes):
    db = sqlite3.connect(os.path.join(tmp, 'Receivables/receivables.sqlite'))
    accts = [json.loads(p) for (p,) in db.execute('select payload from accounts order by rowid')]
    posts = [json.loads(p) for (p,) in db.execute('select payload from postings order by rowid')]
    db.close()
    # Reports keeps active or not; the Back Office's statuses are active, suspended and closed. An account Reports
    # no longer keeps active comes across as closed. The register account number and email come across as kept.
    ACCTS = [{'id': a['id'], 'name': a.get('name') or '', 'no': str(a.get('number') or ''), 'contact': '', 'phone': a.get('phone') or '',
              'email': a.get('email') or '', 'limit': None, 'st': 'active' if a.get('active', True) else 'closed'}
             for a in accts if a.get('store', 'DIAMOND STOP') == 'DIAMOND STOP']
    if any(a['st'] == 'closed' for a in ACCTS): notes.add('Inactive accounts in Reports (shown as closed, no date or reason)', sum(a['st'] == 'closed' for a in ACCTS))
    if any(not a['no'] for a in ACCTS): notes.add('Accounts with no register account number in Reports (the page makes one up)', sum(not a['no'] for a in ACCTS))
    notes.add('Accounts with no credit limit (Reports keeps none)', len(ACCTS))
    known = {a['id'] for a in ACCTS}
    # A reassignment moves a charge to another account; the charge then belongs there.
    owner = {p['id']: p['accountID'] for p in posts}
    for p in posts:
        if p.get('kind') == 'Reassignment' and p.get('reassignsID'): owner[p['reassignsID']] = p['accountID']
    effect = lambda p: -p['amount'] if p['kind'] in ('Payment', 'Credit memo', 'Credit adjustment') else 0 if p['kind'] == 'Reassignment' else p['amount']
    opening, POST, index = {}, [], {}
    kinds = {'Invoice': 'Charge', 'Payment': 'Payment', 'Credit memo': 'Credit', 'Credit adjustment': 'Credit',
             'Debit adjustment': 'Fee', 'Opening balance': 'Opening balance', 'Reversal': 'Reversal'}
    by_id = {p['id']: p for p in posts}
    for p in sorted(posts, key=lambda p: p['date']):
        acct = owner.get(p['id'], p['accountID'])
        if acct not in known: notes.add('Entries on accounts of another store (left out)'); continue
        if p['kind'] == 'Reassignment':
            notes.add('Reassignments (shown as the charge on its new account)'); continue
        if p['date'] < start:
            opening[acct] = opening.get(acct, 0) + effect(p); continue
        if p['date'] > end: continue
        kind, extra = kinds.get(p['kind'], 'Fee'), {}
        if p['kind'] == 'Reversal':
            orig = by_id.get(p.get('reversesID'))
            if orig and orig['id'] in index:
                o = POST[index[orig['id']]]
                extra = {'of': o['id'], 'rk': o['kind'], 'rm': o['method']}
            else:
                kind = 'Credit' if effect(p) < 0 else 'Fee'
                notes.add('Reversals of entries from before the start date (shown as a credit or fee)')
        memo = p.get('category') or (', '.join(l.get('description', '') for l in p.get('lines') or []) if p['kind'] == 'Invoice' else '') or p.get('memo') or ''
        index[p['id']] = len(POST)
        POST.append(dict({'id': len(POST), 'acct': acct, 'date': p['date'], 'kind': kind, 'amt': effect(p) / 100,
                          'ref': p.get('reference') or '', 'memo': memo, 'method': p.get('method') or ''}, **extra))
    # Opening balances go first, dated the day before the start. Ids are positions in the list, so every
    # other entry moves down by that many, and a reversal's pointer to its original moves with it.
    lead = day_add(start, -1)
    first = [{'acct': a, 'date': lead, 'kind': 'Opening balance', 'amt': cents / 100, 'ref': '', 'memo': f'Balance before {start}', 'method': ''}
             for a, cents in opening.items() if cents]
    for p in POST:
        p['id'] += len(first)
        if 'of' in p: p['of'] += len(first)
    for i, p in enumerate(first): p['id'] = i
    return ACCTS, first + POST


def fuel_invoices(tmp, arch, start, end, notes):
    rules = (arch.get('expected') or {}).get('rules') or {}
    method = {'Cash': 'Register cash', 'EFT': 'Bank draft', 'Draft': 'Bank draft'}
    VEND = [{'id': 'sunoco', 'name': 'Sunoco', 'cat': 'Fuel', 'terms': 0, 'method': 'Bank draft', 'pre': 'SUN'}]
    for k, r in rules.items():
        if k == 'sunocomisc': continue
        VEND.append({'id': k, 'name': r.get('name') or k, 'cat': '', 'terms': 0, 'method': method.get(r.get('method'), r.get('method') or 'Check'), 'pre': 'INV'})
    notes.add('Vendors with no terms in Reports (set to 0 days)', len(VEND) - 1)
    INV, DELIV = [], []
    try:
        f = json.load(open(os.path.join(tmp, 'Fuel/fuel.json')))
    except (OSError, ValueError):
        notes.add('Fuel file missing or unreadable (no deliveries)'); return VEND, INV, DELIV
    for dl in sorted(f.get('deliveries') or [], key=lambda x: x.get('deliveryDate') or ''):
        dd = (dl.get('deliveryDate') or '')[:10]
        if not (start <= dd <= end): continue
        if VEND[0]['terms'] == 0 and dl.get('termsDays'): VEND[0]['terms'] = dl['termsDays']
        lines = []
        for g in dl.get('grades') or []:
            tank = FUEL_GRADE_TANK.get(str(g.get('grade', '')).lower(), g.get('grade'))
            gal, amt = g.get('netGallons') or 0, (g.get('amount') or 0) / 100
            lines.append([f'{tank} · {gal:,} gal @ ${float(g.get("rackPrice") or 0):.3f}', amt])
            if gal: DELIV.append({'date': dd, 'tank': tank, 'gal': gal, 'cost': round(amt / gal, 4), 'inv': len(INV)})
        for fee in dl.get('fees') or []:
            lines.append([fee.get('description') or 'Fee', (fee.get('amount') or 0) / 100])
        pay = dl.get('payment')
        INV.append({'id': len(INV), 'vendor': 'sunoco', 'no': dl.get('invoiceNumber') or dl.get('bol') or '—',
                    'date': (dl.get('invoiceDate') or dd)[:10], 'due': (dl.get('dueDate') or dd)[:10],
                    'amt': (dl.get('invoiceTotal') or 0) / 100, 'lines': lines,
                    'paid': {'date': pay['date'][:10], 'method': 'Bank draft' if pay.get('source') == 'draft' else 'Check',
                             'ref': ''} if pay and pay.get('date') else None})
    notes.add('Fuel deliveries copied (from the last downloaded copy; the server may have newer ones)', len(INV))
    return VEND, INV, DELIV


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--start', default='2026-10-01')
    ap.add_argument('--end', default=None, help='default: the latest day Reports has')
    ap.add_argument('--reports-code', default=None, help="Reports' Sources folder, for the built-in tank history")
    a = ap.parse_args()
    tmp = tempfile.mkdtemp(prefix='reports-copy-')
    try:
        copy_books(tmp)
        notes = Notes()
        data = convert(tmp, a.start, a.end, a.reports_code, notes)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, 'real-data.json')
    with open(out + '.tmp', 'w') as fh: json.dump(data, fh, separators=(',', ':'))
    os.replace(out + '.tmp', out)
    m = data['meta']
    print(f'Wrote {out}')
    print(f'{m["start"]} to {m["today"]}: {len(data["DAYS"])} days, {len(m["depts"])} departments, {len(m["grades"])} grades, '
          f'{len(data["ACCTS"])} accounts, {len(data["POST"])} account entries, {len(data["INV"])} fuel invoices, {len(data["PAYOUT"])} cash paid-outs.')
    print('The temporary copies are deleted.' if not os.path.exists(tmp) else f'Could not delete {tmp}')
    print('Not carried over, or carried as zero (counts):')
    for line in notes.report(): print('  ' + line)


if __name__ == '__main__':
    main()
