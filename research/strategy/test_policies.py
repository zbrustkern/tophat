"""Hand fixtures: python3 -B -m unittest discover -s research/strategy -v."""

import unittest

from policies import STRATEGIES, orders


class PolicyTests(unittest.TestCase):
    def order(self, strategy, **overrides):
        args = dict(equity=72000, bond=18000, cash=10000, deposit=1000,
                    vix=20, drawdown=0, month=1, step=1, initial=100000)
        args.update(overrides)
        return orders(strategy, **args)

    def assertOrder(self, actual, expected):
        self.assertEqual(len(actual), 3)
        for got, wanted in zip(actual, expected):
            self.assertIsInstance(got, float)
            self.assertAlmostEqual(got, wanted, places=7)

    def test_interface(self):
        self.assertEqual(STRATEGIES, ('hold', 'annual', 'bands', 'value', 'legacy', 'bounded'))
        for strategy in STRATEGIES:
            with self.subTest(strategy=strategy):
                result = self.order(strategy)
                self.assertOrder(result, self.order(strategy))

    def test_hold_and_non_december_annual_split_only_deposit(self):
        for strategy in ('hold', 'annual'):
            self.assertOrder(self.order(strategy, equity=90000, bond=0), (720., 180., 0.))

    def test_annual_uses_calendar_december_and_post_deposit_wealth(self):
        self.assertOrder(self.order('annual', equity=80000, bond=10000,
                                    month=12, step=3), (-7280., 8180., 0.))
        self.assertOrder(self.order('annual', month=1, step=12), (720., 180., 0.))

    def test_no_deposit_contribution_policies_are_inactive(self):
        for strategy in ('hold', 'bands', 'bounded'):
            self.assertOrder(self.order(strategy, equity=90000, bond=0, cash=100000,
                                        deposit=0, vix=80, drawdown=1), (0., 0., 0.))
        self.assertOrder(self.order('annual', equity=80000, bond=10000,
                                    deposit=0, month=12), (-8000., 8000., 0.))

    def test_bands_cash_shortfall_and_excess(self):
        self.assertOrder(self.order('bands'), (720., 180., 0.))
        self.assertOrder(self.order('bands', cash=0), (0., 0., 0.))
        self.assertOrder(self.order('bands', equity=0, bond=0, cash=100000), (800., 200., 0.))

    def test_bands_underweight_and_band_priority(self):
        self.assertOrder(self.order('bands', equity=90000, bond=0), (0., 900., 0.))
        # Post-deposit sleeve=900; gaps=50 equity, 10 bond; only equity >45.
        inputs = dict(equity=670, bond=170, cash=110, deposit=50)
        self.assertOrder(self.order('bands', **inputs), (50., 0., 0.))
        self.assertOrder(self.order('bands', **inputs, band=10), (41.67, 8.33, 0.))
        # A gap exactly at the band is not prioritized: 45 == 900 * .05.
        self.assertOrder(self.order('bands', equity=675, bond=165, cash=110,
                                    deposit=50), (37.5, 12.5, 0.))

    def test_rounding_and_last_cent(self):
        for deposit, expected in ((0.01, (0.01, 0., 0.)), (0.03, (0.02, 0.01, 0.)),
                                  (0.05, (0.03, 0.01, 0.))):
            self.assertOrder(self.order('bands', equity=0, bond=0, cash=0,
                                        deposit=deposit), expected)
        # Existing .005 cash rounds up to one cent, not ties-to-even.
        self.assertOrder(self.order('bands', equity=0, bond=0, cash=.005,
                                    deposit=.05), (.04, .01, 0.))

    def test_bounded_neutral_clamps_and_combined_drawdown(self):
        self.assertOrder(self.order('bounded'), (720., 180., 0.))
        for vix in (25, 80):
            self.assertOrder(self.order('bounded', vix=vix), (800., 200., 0.))
        for vix in (15, 1):
            self.assertOrder(self.order('bounded', vix=vix), (0., 0., 0.))
        self.assertOrder(self.order('bounded', vix=15, drawdown=.2), (720., 180., 0.))
        self.assertOrder(self.order('bounded', vix=25, drawdown=1), (800., 200., 0.))
        self.assertOrder(self.order('bounded', vix=22, center=22), (720., 180., 0.))
        self.assertOrder(self.order('bounded', vix=18, center=18), (720., 180., 0.))
        self.assertOrder(self.order('bands', vix=80, drawdown=1), (720., 180., 0.))

    def test_value_effective_growth_and_end_month_inflow(self):
        growth = 1.06 ** (1 / 12)
        target = 90000 * growth + 900
        self.assertOrder(self.order('value'), (.8 * target - 72000, .2 * target - 18000, 0.))
        # Twelve end-month payments: 900 * (1 + g + ... + g**11).
        target = 95400 + 900 * sum(growth**i for i in range(12))
        self.assertOrder(self.order('value', step=12, cash=50000),
                         (.8 * target - 72000, .2 * target - 18000, 0.))

    def test_value_retirement_has_no_phantom_deposits(self):
        self.assertOrder(self.order('value', step=12, deposit=0), (4320., 1080., 0.))

    def test_value_unmet_path_and_sales_stay_inside_account(self):
        self.assertOrder(self.order('value', step=12, deposit=0, cash=0), (0., 0., 5400.))
        self.assertOrder(self.order('value', equity=8000, bond=2000, cash=500,
                                    deposit=0, step=12), (400., 100., 84900.))
        self.assertOrder(self.order('value', equity=100000, bond=25000,
                                    deposit=0, step=12), (-23680., -5920., 0.))
        self.assertOrder(self.order('value', equity=100000, bond=0, cash=0,
                                    deposit=0, step=12), (-23680., 19080., 0.))

    def test_legacy_curve_and_full_sleeve_rebalance(self):
        for vix, expected in ((1, (-24000., 12000., 0.)), (15, (-24000., 12000., 0.)),
                              (20, (-16000., 14000., 0.)), (40, (4000., 19000., 0.))):
            self.assertOrder(self.order('legacy', equity=72000, bond=0, cash=28000,
                                        deposit=0, vix=vix), expected)
        self.assertOrder(self.order('legacy'), (-15440., -3860., 0.))

    def test_legacy_inclusive_deadband_and_no_hidden_funding(self):
        for equity in (69000, 70000, 71000):
            self.assertOrder(self.order('legacy', equity=equity, bond=0,
                                        cash=100000-equity, deposit=0), (0., 0., 0.))
        self.assertOrder(self.order('legacy', equity=68999, bond=0,
                                    cash=31001, deposit=0), (-12999., 14000., 0.))
        self.assertOrder(self.order('legacy', equity=80000, bond=20000,
                                    cash=0, deposit=1000, vix=80), (-3240., -810., 0.))

    def test_orders_never_short_holdings_or_require_external_cash(self):
        for strategy in STRATEGIES:
            for equity, bond, cash, deposit in ((0, 0, 0, 0), (90000, 0, 0, 1000),
                                                (0, 80000, 10000, 0), (72000, 18000, 10000, 1000)):
                with self.subTest(strategy=strategy, equity=equity, bond=bond):
                    e, b, unmet = self.order(strategy, equity=equity, bond=bond,
                                             cash=cash, deposit=deposit, month=12, step=120)
                    self.assertGreaterEqual(equity + e, -1e-8)
                    self.assertGreaterEqual(bond + b, -1e-8)
                    self.assertLessEqual(e + b, cash + deposit + 1e-8)
                    self.assertGreaterEqual(unmet, 0)

    def test_invalid_inputs_fail_explicitly(self):
        for overrides in (dict(equity=-1), dict(cash=float('nan')), dict(vix=0),
                          dict(drawdown=1.1), dict(month=0), dict(step=0), dict(band=-1)):
            with self.assertRaises(ValueError):
                self.order('bands', **overrides)
        with self.assertRaises(ValueError):
            self.order('bands', deposit=1.005)
        with self.assertRaises(ValueError):
            self.order('unknown')


if __name__ == '__main__':
    unittest.main()
