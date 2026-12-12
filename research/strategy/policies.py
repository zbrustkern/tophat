"""Frozen study policies; Python 3.11 standard library, no execution or I/O.

Inputs are signal-close dollars before the deposit. Outputs are signed equity
and bond orders plus unmet value-path dollars, before fees and withdrawals.
Only the contribution policies round holdings and orders to cents, matching TS.
"""

import math

STRATEGIES = ('hold', 'annual', 'bands', 'value', 'legacy', 'bounded')


def _round(value):
    """JS Math.round for nonnegative values (Python round uses ties-to-even)."""
    whole = math.floor(value)
    return whole + (value - whole >= 0.5)


def _clip(value, low, high):
    return max(low, min(high, value))


def _contribution(equity, bond, cash, deposit, band, tilt):
    """The one-account 80/20/0 projectContribution slice, in integer cents."""
    before = [_round(equity * 100), _round(bond * 100)]
    cash = _round(cash * 100)
    budget = _round(deposit * 100)
    if abs(budget / 100 - deposit) > 1e-8:
        raise ValueError('Contribution deposit must be in dollars and cents')
    balance = sum(before) + cash + budget
    if balance > 2**53 - 1:
        raise ValueError('Contribution balances exceed the TS safe integer range')
    target_cash = min(balance, max(0, _round(balance * (0.1 + tilt))))
    sleeve = balance - target_cash
    exact = [sleeve * weight for weight in (0.8, 0.2)]
    target = [math.floor(amount) for amount in exact]
    for i in sorted(range(2), key=lambda i: -(exact[i] - target[i])):
        if sum(target) < sleeve:
            target[i] += 1
    gaps = [max(0, target[i] - before[i]) for i in range(2)]
    priority = [i for i in range(2)
                if target[i] - before[i] > sleeve * band / 100]
    available = max(0, budget - max(0, target_cash - cash))
    changes = [0, 0]
    for group in (priority, [i for i in range(2) if i not in priority]):
        demand = sum(gaps[i] for i in group)
        if not demand or not available:
            continue
        spend = min(demand, available)
        portions = []
        for i in group:
            amount = spend * (gaps[i] / demand)
            changes[i] = math.floor(amount)
            available -= changes[i]
            portions.append((i, amount - changes[i]))
        for i, _ in sorted(portions, key=lambda item: -item[1]):
            if available and changes[i] < gaps[i]:
                changes[i] += 1
                available -= 1
    return changes[0] / 100, changes[1] / 100, 0.0


def orders(strategy, equity, bond, cash, deposit, vix, drawdown, month,
           step, initial, band=5, center=20):
    """Return (equity buy dollars, bond buy dollars, unmet path dollars).

    Negative orders sell. December annual rebalancing and legacy cash targets
    use wealth including this deposit. Legacy retains all cash inside its
    inclusive 1% deadband; outside it, the full target sleeve is reset to 80/20.
    Value averaging also targets an 80/20 sleeve, capped at total account wealth.
    Its deterministic path assumes a constant deposit for all elapsed months;
    deposit=0 selects the retirement path without any hypothetical inflows.
    center adjusts only Bounded's VIX neutral point; band affects Bands/Bounded.
    Neither contribution policy sells or spends existing cash.
    """
    if strategy not in STRATEGIES:
        raise ValueError(f'Unknown strategy: {strategy}')
    if not all(math.isfinite(x) and x >= 0
               for x in (equity, bond, cash, deposit, initial)):
        raise ValueError('Money inputs must be finite and nonnegative')
    if not (math.isfinite(vix) and vix > 0 and
            math.isfinite(drawdown) and 0 <= drawdown <= 1 and
            math.isfinite(band) and 0 <= band <= 100 and
            math.isfinite(center) and center > 0):
        raise ValueError('Invalid VIX, drawdown, band or center')
    if not (isinstance(month, int) and 1 <= month <= 12 and
            isinstance(step, int) and step >= 1):
        raise ValueError('month must be 1..12 and step a positive integer')

    total = equity + bond + cash + deposit
    if not math.isfinite(total):
        raise ValueError('Total wealth must be finite')
    if strategy == 'hold' or (strategy == 'annual' and month != 12):
        return 0.72 * deposit, 0.18 * deposit, 0.0
    if strategy == 'annual':
        return 0.72 * total - equity, 0.18 * total - bond, 0.0
    if strategy in ('bands', 'bounded'):
        tilt = 0.0
        if strategy == 'bounded':
            tilt = _clip(_clip((center - vix) / 100, -0.05, 0.05)
                         - _clip(drawdown / 4, -0.05, 0.05), -0.05, 0.05)
        return _contribution(equity, bond, cash, deposit, band, tilt)
    if strategy == 'legacy':
        cash_weight = _clip(0.40 - (vix - 15) * 0.02, 0.05, 0.40)
        target = total * (1 - cash_weight)
        gap = target - (equity + bond)
        if abs(gap) / (total or 1) <= 0.01:
            return 0.0, 0.0, 0.0
        return 0.8 * target - equity, 0.2 * target - bond, 0.0

    exponent = math.log1p(0.06) / 12
    path = (0.9 * initial * math.exp(step * exponent)
            + 0.9 * deposit * math.expm1(step * exponent) / math.expm1(exponent))
    target = min(path, total)
    return 0.8 * target - equity, 0.2 * target - bond, max(0.0, path - total)
