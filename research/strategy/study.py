"""Fixed-budget month-end study. Standard library only. Run from any directory."""
import argparse
import csv
import json
import math
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from policies import STRATEGIES, orders
from prepare import ROOT, sha

PERIODS = {'development': (2003, 2014), 'holdout': (2015, 2025), 'full': (2003, 2025),
           'crisis': (2007, 2009), 'pandemic': (2020, 2020), 'rate_shock': (2022, 2022)}
CASES = {'base': {}, 'free': {'bps': 0}, 'high_cost': {'bps': 25}, 'taxable': {'taxable': True},
         'band2': {'band': 2}, 'band10': {'band': 10}, 'vix18': {'center': 18}, 'vix22': {'center': 22}}


def load(folder=ROOT / 'data'):
    path = folder / 'months.csv'
    manifest = json.loads((folder / 'manifest.json').read_text())
    if sha(path) != manifest['months_sha256']:
        raise ValueError('Monthly data changed')
    with path.open() as f:
        data = [{k: date.fromisoformat(v) if k in ('start', 'signal', 'end') else
                 float(v) if v else None for k, v in row.items()} for row in csv.DictReader(f)]
    if len(data) != 276 or len(data) != manifest['rows']:
        raise ValueError('Expected all 276 months')
    for i, r in enumerate(data):
        end = r['end']
        if not (r['start'] < r['signal'] < end and end.year == 2003 + i // 12 and end.month == i % 12 + 1
                and (not i or data[i - 1]['end'] == r['start'])):
            raise ValueError('Broken signal or execution dates')
        if not (r['vix'] > 0 and 0 <= r['drawdown'] <= 1):
            raise ValueError('Missing risk data')
        if any(not math.isfinite(v) for k, v in r.items() if k.startswith(('pre_', 'post_'))):
            raise ValueError('Missing market data')
    return data


@dataclass
class Book:
    stock: float
    bond: float
    cash: float
    stock_basis: float
    bond_basis: float
    friction: float
    taxable: bool
    volume: float = 0
    fees: float = 0
    taxes: float = 0

    @property
    def total(self):
        return self.stock + self.bond + self.cash

    def grow(self, row, part):
        for asset, rate in [('stock', .15), ('bond', .24), ('cash', .24)]:
            key = part + '_' + asset
            start = getattr(self, asset)
            gain = start * row[key]
            income = max(0, gain) if asset == 'cash' else start * row[key + '_dist']
            tax = income * rate if self.taxable else 0
            self.taxes += tax
            setattr(self, asset, start + gain - tax)
            if asset != 'cash':
                basis = asset + '_basis'
                setattr(self, basis, getattr(self, basis) + income - tax)

    def sale_rate(self, asset):
        value = getattr(self, asset)
        if not self.taxable or not value:
            return 0
        return .15 * max(0, 1 - getattr(self, asset + '_basis') / value)

    def sell(self, asset, requested):
        value = getattr(self, asset)
        if not value or requested <= 0:
            return
        amount = min(requested, value)
        tax = amount * self.sale_rate(asset)
        fee = amount * self.friction
        self.taxes += tax
        self.fees += fee
        self.volume += amount
        self.cash += amount - fee - tax
        basis = asset + '_basis'
        setattr(self, basis, getattr(self, basis) * (1 - amount / value))
        setattr(self, asset, value - amount)

    def execute(self, trades):
        # Fixed dollar orders. Sell first, then scale all buys equally if cash is short.
        for asset, amount in trades.items():
            self.sell(asset, -amount)
        cost = sum(max(0, n) for n in trades.values()) * (1 + self.friction)
        scale = min(1, self.cash / cost) if cost else 1
        for asset, amount in trades.items():
            purchase = max(0, amount) * scale
            fee = purchase * self.friction
            self.fees += fee
            self.volume += purchase
            self.cash -= purchase + fee
            setattr(self, asset, getattr(self, asset) + purchase)
            basis = asset + '_basis'
            setattr(self, basis, getattr(self, basis) + purchase)
        self.check()

    def withdraw(self, requested):
        # Same mechanical settlement across policies. Liquidate only enough
        # to cover the net request, allowing for tax and friction on sales.
        if requested > self.cash:
            assets = ('stock', 'bond')
            proceeds = sum(getattr(self, a) * (1 - self.friction - self.sale_rate(a)) for a in assets)
            fraction = min(1, (requested - self.cash) / proceeds) if proceeds else 0
            for a in assets:
                self.sell(a, getattr(self, a) * fraction)
        paid = min(requested, self.cash)
        self.cash -= paid
        self.check()
        return paid

    def check(self):
        if min(self.stock, self.bond, self.cash) < -1e-7 or not math.isfinite(self.total):
            raise ArithmeticError('Unfunded trade')
        self.cash = max(0, self.cash)


def xirr(flows):
    """Annual rate on actual dates. These paths have at most one sign change."""
    start = flows[0][0]
    terms = [((day - start).days / 365, amount) for day, amount in flows if amount]
    if not any(amount > 0 for _, amount in terms):
        return -1
    lo, hi = -.999999, 1.
    def npv(rate):
        return sum(c / (1 + rate) ** years for years, c in terms)
    while npv(hi) > 0:
        hi *= 2
    for _ in range(64):
        mid = (lo + hi) / 2
        if npv(mid) > 0:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def risk(nav):
    """Deepest month-end fall, peak and trough indices, months from trough to recovery."""
    high = nav[0]
    high_i = peak = low = 0
    depth = 0
    for i, value in enumerate(nav):
        if value >= high:
            high, high_i = value, i
        elif 1 - value / high > depth:
            depth, peak, low = 1 - value / high, high_i, i
    recovery = next((i - low for i in range(low, len(nav)) if nav[i] >= nav[peak]), None)
    return depth, peak, low, recovery


def simulate(rows, strategy, retirement=False, bps=5, taxable=False, band=5, center=20):
    initial, deposit, withdrawal = (500000, 0, 2500) if retirement else (100000, 1000, 0)
    book = Book(.72 * initial, .18 * initial, .1 * initial, .72 * initial, .18 * initial, bps / 10000, taxable)
    nav, dates, trace = [1.], [rows[0]['start']], []
    missed = paid_total = 0.
    for step, row in enumerate(rows, 1):
        opening, cost = book.total, book.fees + book.taxes
        book.grow(row, 'pre')
        buy_stock, buy_bond, path_gap = orders(strategy, book.stock, book.bond, book.cash, deposit,
                                               row['vix'], row['drawdown'], row['end'].month,
                                               step, initial, band=band, center=center)
        book.grow(row, 'post')
        before = book.total
        book.cash += deposit
        book.execute({'stock': buy_stock, 'bond': buy_bond})
        paid = book.withdraw(withdrawal)
        paid_total += paid
        missed += withdrawal - paid
        trading_cost = before + deposit - paid - book.total
        if trading_cost < -1e-6 or trading_cost > book.fees + book.taxes - cost + 1e-6:
            raise ArithmeticError('Cash conservation failure')
        # End-of-month cash flows excluded, including any unpaid part.
        nav.append(nav[-1] * ((book.total - deposit + paid) / opening if opening else 1))
        dates.append(row['end'])
        trace.append(dict(date=row['end'], signal=row['signal'], stock_order=buy_stock, bond_order=buy_bond,
                          deposit=deposit, withdrawal=paid, stock=book.stock, bond=book.bond, cash=book.cash,
                          wealth=book.total, nav=nav[-1], value_gap=path_gap, fees=book.fees, taxes=book.taxes))
    n = len(rows)
    real = book.total * rows[0]['cpi_start'] / rows[-1]['cpi_end']
    flows = [(dates[0], -initial)] + [(t['date'], t['withdrawal'] - deposit) for t in trace]
    flows[-1] = (dates[-1], flows[-1][1] + book.total)
    dd, peak, trough, recovery = risk(nav)
    stats = dict(strategy=strategy, months=n, initial=initial, deposits=n * deposit, withdrawn=paid_total,
                 withdrawal_miss=max(0, round(missed, 2)), terminal=book.total, real=real,
                 goal_gap=None if retirement else max(0, 250000 - real),
                 cagr=nav[-1] ** (12 / n) - 1, xirr=xirr(flows), drawdown=dd,
                 peak=dates[peak], trough=dates[trough], recovery_months=recovery,
                 cash_only_months=sum(t['stock_order'] == t['bond_order'] == 0 for t in trace) if deposit else None,
                 mean_equity=sum(t['stock'] / t['wealth'] if t['wealth'] else 0 for t in trace) / n,
                 end_equity=book.stock / book.total if book.total else 0,
                 mean_cash=sum(t['cash'] / t['wealth'] if t['wealth'] else 0 for t in trace) / n,
                 minimum_cash=min(t['cash'] for t in trace), traded=book.volume,
                 annual_turnover=12 * book.volume / sum(t['wealth'] for t in trace) if book.volume else 0,
                 fees=book.fees, taxes=book.taxes, value_misses=sum(t['value_gap'] > .005 for t in trace),
                 max_value_gap=max(t['value_gap'] for t in trace))
    return stats, trace


def write(folder, name, rows):
    with (folder / (name + '.csv')).open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0].keys(), lineterminator='\n')
        writer.writeheader()
        for row in rows:
            writer.writerow({k: round(v, 8) if isinstance(v, float) else v for k, v in row.items()})


def run(folder, data):
    folder.mkdir(parents=True, exist_ok=True)
    results, rolling, audit = [], [], []
    for period, (first, last) in PERIODS.items():
        subset = [r for r in data if first <= r['end'].year <= last]
        for label, options in CASES.items():
            for strategy in STRATEGIES:
                stats, trace = simulate(subset, strategy, **options)
                results.append(dict(period=period, case=label, **stats))
                if period in ('full', 'holdout') and label == 'base':
                    audit.extend(dict(period=period, strategy=strategy, **t) for t in trace)
    for start in range(2003, 2017):
        subset = [r for r in data if start <= r['end'].year <= start + 9]
        for strategy in STRATEGIES:
            stats, _ = simulate(subset, strategy, retirement=True)
            rolling.append(dict(first=start, last=start + 9, **stats))
    write(folder, 'outcomes', results)
    write(folder, 'retirement', rolling)
    write(folder, 'monthly', audit)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=ROOT / 'results')
    args = parser.parse_args()
    run(args.output, load())
