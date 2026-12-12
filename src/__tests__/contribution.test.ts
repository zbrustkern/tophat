import { expect, it } from 'vitest';
import type { RebalancePlan, SavingsPlan } from '@/types/chart';
import { projectContribution, total, type Account, type Mix } from '@/lib/calculations/contribution';
import { contributionContext, defaultHouseholdPolicy } from '@/lib/contributionContext';
import { DEMO_SETTINGS } from '@/lib/demoEngine';

const policy = { weights: { equity: 60, bond: 40, crypto: 0 }, band: 2, excluded: [] };
const account: Account = {
  id: 'a', name: 'Brokerage', wrapper: 'taxable', cashPercent: 0, floor: 0, cap: .1,
  amounts: { cash: 0, equity: 800, bond: 200, crypto: 0 }, speculative: 0, reserve: false, policy
};
const cents = (m: Mix) => Object.values(m).reduce((sum, v) => sum + Math.round(v * 100), 0);

it('directs a new deposit to underweights without touching existing principal', () => {
  const result = projectContribution({ account, deposit: 500 });
  expect(result.changes).toEqual({ equity: 100, bond: 400, crypto: 0, cash: 0 });
  expect(result.after).toEqual(result.target);
  const small = projectContribution({ account, deposit: 10 });
  expect(small.changes.bond).toBe(10);
  expect(small.after.equity).toBe(800);
  expect(account.amounts.bond).toBe(200);
});

it('uses bands to prioritize the largest relative drift and respects exclusions', () => {
  const a = { ...account, amounts: { ...account.amounts, cash: 1000 }, policy: { ...policy, band: 27 } };
  const first = projectContribution({ account: a, deposit: 250 });
  expect(first.priority).toEqual(['bond']);
  expect(first.changes.bond).toBe(250);
  const limited = projectContribution({ account: { ...a, policy: { ...policy, excluded: ['bond'] } }, deposit: 250 });
  expect(limited.changes).toEqual({ cash: 0, equity: 250, bond: 0, crypto: 0 });
  const blocked = projectContribution({ account: { ...account, policy: { ...policy, excluded: ['bond'] } }, deposit: 250 });
  expect(blocked.residual).toBe(250);
});

it('caps speculative exposure including existing speculative stock', () => {
  const a = { ...account, speculative: 100, policy: { ...policy, weights: { equity: 0, bond: 0, crypto: 100 } } };
  const result = projectContribution({ account: a, deposit: 500 });
  expect(result.capped).toBe(true);
  expect(result.changes.cash).toBe(500);
  expect(projectContribution({ account: { ...a, speculative: 0 }, deposit: 500 }).changes.crypto).toBe(111.11);
});

it('conserves cents across rounding, caps, bands, cash protection and overlays', () => {
  for (let i = 0; i < 500; i++) {
    const deposit = i * 131 % 49817 / 100;
    const a = { ...account, cashPercent: i % 101, floor: i % 30, cap: (i % 21) / 100,
      policy: { ...policy, weights: { equity: i % 80, bond: 20, crypto: 80 - i % 80 } } };
    const r = projectContribution({ account: a, deposit, vix: 1 + i % 50, drawdown: (i % 30) / 100 });
    expect(cents(r.changes)).toBe(Math.round(deposit * 100));
    expect(cents(r.after)).toBe(cents(r.before) + cents(r.changes));
    expect(cents(r.target)).toBe(cents(r.after));
    expect(Math.min(...Object.values(r.changes))).toBeGreaterThanOrEqual(0);
    expect(r.after.crypto).toBeLessThanOrEqual((total(r.after) - r.after.cash) * a.cap + 1e-7);
    expect(r.after.cash).toBeGreaterThanOrEqual(Math.min(a.floor, deposit));
  }
});

it.each([1, 15, 20, 35, 100])('keeps existing reserves and new money protected at VIX %s', vix => {
  const r = projectContribution({ account: { ...account, reserve: true, floor: 2000 }, deposit: 500, vix, drawdown: 1 });
  expect(r.changes.cash).toBe(500);
  expect(r.floorShortfall).toBe(1500);
  expect(r.tilt).toBe(0);
});

it('bounds independent overlays and respects the hard floor regardless of tilt', () => {
  const a = { ...account, cashPercent: 10, floor: 90 };
  const scenario = { account: a, deposit: 500 };
  expect(projectContribution(scenario).changes.cash).toBe(150);
  expect(projectContribution({ ...scenario, vix: 20 }).changes.cash).toBe(150);
  expect(projectContribution({ ...scenario, drawdown: .04 }).changes.cash).toBe(135);
  expect(projectContribution({ ...scenario, vix: 35, drawdown: 1 })).toMatchObject({ tilt: -.05, changes: { cash: 90 } });
});

it('uses household and wrapper restrictions only to constrain the chosen account', () => {
  const other = { ...account, id: 'other', amounts: { ...account.amounts, equity: 0, bond: 2000 } };
  const household = { others: [other], policy: { ...policy, cashPercent: 0, locations: [] } };
  const r = projectContribution({ account, household, deposit: 500 });
  expect(r.changes).toEqual({ equity: 100, bond: 0, cash: 400, crypto: 0 });
  expect(r.household?.after.bond).toBe(2200);
  expect(total(r.household!.after)).toBe(3500);
  expect(other.amounts.bond).toBe(2000);
  const blocked = projectContribution({ account, deposit: 500, household: { ...household,
    policy: { ...household.policy, locations: [{ asset: 'equity', wrapper: 'taxable' }] } } });
  expect(blocked.residual).toBe(500);
  expect(blocked.blocked).toEqual(['equity']);
  expect(() => projectContribution({ account, deposit: 500, household: { ...household, others: [account] } })).toThrow();
});

it('does not direct money to another account to cover its cash floor', () => {
  const other = { ...account, id: 'second', floor: 999, amounts: { ...account.amounts, equity: 600, bond: 400 } };
  const household = { policy: { ...policy, locations: [], cashPercent: 0 }, others: [other] };
  expect(projectContribution({ account, household, deposit: 500 }).changes.cash).toBe(0);
  expect(defaultHouseholdPolicy([account, { ...other, reserve: true }]).cashPercent).toBe(50);
});

it.each([-1, 1.005, NaN, Infinity])('rejects an invalid deposit %s', deposit => {
  expect(() => projectContribution({ account, deposit })).toThrow(/deposit/);
});

it('rejects impossible policies and invalid overlays', () => {
  const invalid = { ...policy, weights: { ...policy.weights, crypto: 1 } };
  expect(() => projectContribution({ account: { ...account, policy: invalid }, deposit: 500 })).toThrow(/100%/);
  expect(() => projectContribution({ account, deposit: 500, vix: 0 })).toThrow(/VIX/);
  expect(() => projectContribution({ account, deposit: 500, drawdown: 1.01 })).toThrow(/drawdown/);
});

const settings = { ...DEMO_SETTINGS, activePlans: {} };
const plan: RebalancePlan = { id: 'p', planType: 'rebalance', planName: 'Fund', membership: 'baseline',
  lastUpdated: new Date(0), details: { currentCash: 1000, currentEquity: 10000, initialPrincipal: 11000,
    monthlyContribution: 200, cashFloor: 1000, monthsElapsed: 0, targetAnnualReturn: 0, mockVix: 15, taxType: 'taxable' } };
const goal: SavingsPlan = { ...plan, id: 'g', planType: 'savings', planName: 'Roof',
  details: { goalType: 'target_amount', linkedPortfolioIds: ['p'], currentBalance: 0,
    targetAmount: 1500, returnRate: 0, taxRate: 0, timelineYears: 1 } };

it('shows all linked horizons but adds only the next year of needs to the account floor', () => {
  const later = { ...goal, id: 'later', details: { ...goal.details, timelineYears: 2 } };
  const goalShares = [goal, later].map(g => ({ accountId: 'p', goalId: g.id, share: .5 }));
  const c = contributionContext(plan, [plan, goal, later], { ...settings, goalShares });
  expect(c.withdrawals).toEqual([{ name: 'Roof', months: 12, amount: 1500 }, { name: 'Roof', months: 24, amount: null }]);
  expect(c.account.floor).toBe(2500);
  expect(c.savedDeposit).toBe(200);
  expect(c.useHousehold).toBe(false);
  expect(projectContribution({ account: c.account, deposit: 500 }).floorShortfall).toBe(1000);
  expect(plan.details.cashFloor).toBe(1000);
});

it('prorates a shared milestone once and holds cash for broken links', () => {
  const p2 = { ...plan, id: 'p2' };
  const linked = { ...goal, details: { ...goal.details, linkedPortfolioIds: ['p', 'p2'] } };
  const c = contributionContext(plan, [plan, p2, linked], settings);
  expect(c.account.floor).toBe(1750);
  expect(c.household?.others[0].floor).toBe(1750);
  const broken = contributionContext(plan, [plan, linked], settings);
  expect(broken.warnings[0]).toMatch(/missing/);
  expect(broken.account.reserve).toBe(true);
  const variant = { ...goal, membership: 'variant' as const };
  expect(contributionContext(plan, [plan, variant], settings).withdrawals).toEqual([]);
});

it('does not add an emergency goal to its own protected reserve a second time', () => {
  const reserve: RebalancePlan = { ...plan, details: { ...plan.details, portfolioPurpose: 'Cash Reserve',
    currentEquity: 0, currentCash: 20000, cashFloor: 20000 } };
  const emergency: SavingsPlan = { ...goal, details: { ...goal.details, priority: 'reserve', targetAmount: 20000 } };
  const c = contributionContext(reserve, [reserve, emergency], settings);
  expect(c.account.floor).toBe(20000);
  expect(c.warnings).toEqual([]);
  expect(projectContribution({ account: c.account, deposit: 500 })).toMatchObject({ floorShortfall: 0, changes: { cash: 500 } });
});

it.each([{ vix: 35 }, { drawdown: .2 }])('tilts both cash targets without reducing protected cash for %o', overlay => {
  const a = { ...account, amounts: { ...account.amounts, cash: 80 }, cashPercent: 10 };
  const household = { others: [], policy: { ...policy, locations: [], cashPercent: 10 } };
  const scenario = { account: a, household, deposit: 25 };
  expect(projectContribution(scenario).changes.cash).toBe(25);
  const r = projectContribution({ ...scenario, ...overlay });
  expect(r.changes.cash).toBe(0);
  expect(r.household?.target.cash).toBe(55.25);
  const floored = projectContribution({ ...scenario, ...overlay, account: { ...a, floor: 100 } });
  expect(floored.changes.cash).toBe(20);
  expect(floored.household?.target.cash).toBe(100);
});

it('uses normalized claims at zero principal and assigns the last cent once', () => {
  const a = { ...plan, details: { ...plan.details, currentCash: 0, currentEquity: 0, cashFloor: 0 } };
  const b = { ...a, id: 'q' };
  const linked = { ...goal, details: { ...goal.details, linkedPortfolioIds: ['p','q'], targetAmount: 1000.01 } };
  const config = { ...settings, goalShares: [{ accountId: 'p', goalId: 'g', share: .6 }, { accountId: 'q', goalId: 'g', share: .4 }] };
  expect(contributionContext(a, [b, a, linked], config).account.floor).toBe(600.01);
  expect(contributionContext(b, [a, b, linked], config).account.floor).toBe(400);
});
