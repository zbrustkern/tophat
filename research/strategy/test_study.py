import csv
import math
from datetime import date, timedelta
from pathlib import Path
import tempfile
import unittest

from study import Book, STRATEGIES, load, risk, run, simulate, xirr


class Backtest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = load()

    def test_calendar_and_missing_data(self):
        self.assertEqual(len(self.rows), 276)
        self.assertEqual(self.rows[0]['start'], date(2002, 12, 31))
        self.assertEqual(self.rows[-1]['end'], date(2025, 12, 31))
        self.assertTrue(all(r['start'] < r['signal'] < r['end'] for r in self.rows))
        self.assertEqual([r['end'].isoformat()[:7] for r in self.rows if r['cpi_end'] is None], ['2025-10'])
        for asset in ['stock', 'bond']:
            self.assertGreater(sum(r['pre_' + asset + '_dist'] + r['post_' + asset + '_dist'] for r in self.rows), 0)

    def test_funding_is_end_month_and_returns_exclude_it(self):
        month = {k: 0 if k.startswith(('pre_', 'post_')) else v for k, v in self.rows[0].items()}
        month.update(pre_stock=.1, post_stock=.1, cpi_start=100, cpi_end=110)
        out, trace = simulate([month], 'hold', bps=0)
        # $72k stock earns 21%, $28k defensive earns 0, then $1k arrives.
        self.assertAlmostEqual(out['terminal'], 116120)
        self.assertAlmostEqual(out['real'], 116120 / 1.1)
        self.assertAlmostEqual(out['goal_gap'], 250000 - 116120 / 1.1)
        self.assertAlmostEqual(trace[0]['nav'], 1.1512)
        self.assertAlmostEqual(trace[0]['stock'], 72000 * 1.21 + 720)
        self.assertAlmostEqual(out['xirr'], 1.1512 ** (365 / 31) - 1)

    def test_causality_including_execution_day_and_inflation(self):
        # December exercises the periodic rebalance as well.
        prefix = self.rows[:12]
        changed = dict(prefix[-1], post_stock=-.8, post_bond=.25, cpi_end=999)
        for strategy in STRATEGIES:
            _, a = simulate(prefix, strategy)
            _, b = simulate(prefix[:-1] + [changed] + self.rows[12:14], strategy)
            self.assertEqual(a[:-1], b[:11], strategy)
            for key in ['stock_order', 'bond_order', 'value_gap']:
                self.assertEqual(a[-1][key], b[11][key], strategy)
            self.assertNotEqual(a[-1]['wealth'], b[11]['wealth'])

    def test_no_free_cash_and_withdrawal_shortfall(self):
        book = Book(0, 0, 100, 0, 0, .01, False)
        book.execute({'stock': 200, 'bond': 100})
        self.assertAlmostEqual(book.stock, 2 * book.bond)
        self.assertAlmostEqual(book.cash, 0)
        self.assertAlmostEqual(book.total, 100 / 1.01)
        self.assertAlmostEqual(book.withdraw(200), 100 * .99 / 1.01)
        self.assertAlmostEqual(book.total, 0)
        self.assertAlmostEqual(book.withdraw(100), 0)

    def test_tax_sensitivity_basis_and_gain(self):
        book = Book(100, 0, 100, 60, 0, 0, True)
        book.grow(dict(pre_stock=.05, pre_stock_dist=.05, pre_bond=0, pre_bond_dist=0, pre_cash=.01), 'pre')
        self.assertAlmostEqual(book.taxes, .75 + .24)
        self.assertAlmostEqual(book.stock_basis, 64.25)
        book.sell('stock', 104.25 / 2)
        self.assertAlmostEqual(book.taxes, .75 + .24 + 20 * .15)
        self.assertAlmostEqual(book.stock_basis, 64.25 / 2)

    def test_return_and_recovery(self):
        day = date(2017, 1, 1)
        self.assertAlmostEqual(xirr([(day, -100), (day + timedelta(days=365), 105)]), .05)
        self.assertEqual(risk([1, 2, 1, 1.5, 2, 2.1]), (.5, 1, 2, 2))
        self.assertEqual(risk([1, 2, 1]), (.5, 1, 2, None))

    def test_buy_hold_without_costs_matches_independent_cash_flow_sum(self):
        rows = self.rows[-132:]
        total = 0
        for asset, weight in [('stock', .72), ('bond', .18), ('cash', .1)]:
            future = 1
            for r in reversed(rows):
                total += 1000 * weight * future
                future *= (1 + r['pre_' + asset]) * (1 + r['post_' + asset])
            total += 100000 * weight * future
        stats, _ = simulate(rows, 'hold', bps=0)
        self.assertAlmostEqual(stats['terminal'], total, places=6)

    def test_no_retirement_overlay_without_new_cash(self):
        rows = self.rows[:120]
        _, fixed = simulate(rows, 'hold', retirement=True)
        for strategy in ('bands', 'bounded'):
            _, trace = simulate(rows, strategy, retirement=True)
            self.assertEqual(trace, fixed)

    def test_all_windows_use_identical_budgets(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            run(folder, self.rows)
            for filename, count in [('outcomes', 288), ('retirement', 84)]:
                with (folder / (filename + '.csv')).open() as f:
                    rows = list(csv.DictReader(f))
                self.assertEqual(len(rows), count)
                for row in rows:
                    self.assertGreaterEqual(float(row['minimum_cash']), 0)
                    self.assertTrue(all(math.isfinite(float(row[k])) for k in ['xirr','drawdown','cagr','terminal']))
                    if filename == 'retirement':
                        self.assertEqual(int(row['initial']), 500000)
                        self.assertEqual(int(row['deposits']), 0)
                        self.assertAlmostEqual(float(row['withdrawn']) + float(row['withdrawal_miss']), 300000, places=2)
                    else:
                        self.assertEqual(int(row['initial']), 100000)
                        self.assertEqual(int(row['deposits']), 1000 * int(row['months']))
                        self.assertEqual(float(row['withdrawn']), 0)


if __name__ == '__main__':
    unittest.main()
