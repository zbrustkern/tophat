import { expect, it } from 'vitest';
import { fundingSources, householdGoal } from '@/lib/goalFunding';
import { DEMO_SETTINGS } from '@/lib/demoEngine';
import { selectHousehold } from '@/lib/householdSelection';
import type { RebalancePlan, SavingsPlan, CollegePlan } from '@/types/chart';

const base = { lastUpdated: new Date(0), membership: 'baseline' as const };
const account: RebalancePlan = { ...base, id: 'p', planName: 'Account', planType: 'rebalance',
  details: { currentCash: 0, currentEquity: 100000, initialPrincipal: 100000, targetAnnualReturn: .1,
    monthlyContribution: 999, monthsElapsed: 0, taxType: 'taxable', mockVix: 15 } };
const home: SavingsPlan = { ...base, id: 'home', planName: 'Deposit', planType: 'savings',
  details: { goalType: 'target_amount', linkedPortfolioIds: ['p'], timelineYears: 1, currentBalance: 9876,
    targetAmount: 78000, taxRate: 0, useGlobalSettings: false, returnRate: 0 } };
const college: CollegePlan = { ...base, id: 'c', planName: 'Tuition', planType: 'college',
  details: { childAge: 17, collegeAge: 18, monthlyContribution: 1000, currentBalance: 0, targetAmount: 50000,
    targetDollarBasis: 'enrollment', returnRate: 0, useGlobalSettings: false, calculationMode: 'goal', linkedPortfolioIds: ['p'] } };
const split = [{ accountId: 'p', goalId: 'home', share: .6 }, { accountId: 'p', goalId: 'c', share: .4 }];
const goals = [home, college];

it('allocates opening principal and account growth once without injecting deposits', () => {
  const selected = selectHousehold([account, ...goals], {}, split);
  expect(selected.issues).toEqual([]);
  const first = householdGoal(home, selected.funding, DEMO_SETTINGS);
  const second = householdGoal(college, selected.funding, DEMO_SETTINGS);
  expect(first.opening).toBe(60000);
  expect(second.opening).toBe(40000);
  expect(first.projected! + second.projected!).toBeCloseTo(110000);
  expect(first.required).toBeCloseTo(1000);
  expect(second.required).toBeCloseTo(500);
  expect(home.details.currentBalance).toBe(9876);
  const remaining = fundingSources([account], [college], split);
  expect(householdGoal(college, remaining, DEMO_SETTINGS).opening).toBe(40000);
});

it('withholds a funding estimate when sources conflict or disappear', () => {
  for (const sources of [[], fundingSources([account], goals), fundingSources([account], goals, split.slice(1)),
    fundingSources([account], goals, split.map(s => ({ ...s, share: .8 }))), fundingSources([account], goals, [...split, split[0]])]) {
    expect(householdGoal(home, sources, DEMO_SETTINGS)).toMatchObject({ required: null, error: expect.any(String) });
  }
});

it('keeps reserves and wrapper restrictions visible for the affected goal only', () => {
  const sources = fundingSources([{ ...account, details: { ...account.details, cashFloor: 10000, taxType: '529' } }], goals, split);
  expect(householdGoal(home, sources, DEMO_SETTINGS).error).toMatch(/education/);
  expect(householdGoal(college, sources, DEMO_SETTINGS).opening).toBe(36000);
  const reserve = fundingSources([{ ...account, details: { ...account.details, portfolioPurpose: 'Cash Reserve' } }], [home]);
  expect(householdGoal(home, reserve, DEMO_SETTINGS).error).toMatch(/liquidity/);
  for (const taxType of ['preTax', 'postTax', undefined] as const) {
    const held = fundingSources([{ ...account, details: { ...account.details, taxType } }], [home]);
    expect(householdGoal(home, held, DEMO_SETTINGS).required).toBeNull();
  }
});

it('defaults a single new goal to 100% when only unrelated former claims remain', () => {
  const replacement = { ...home, id: 'other' };
  const sources = fundingSources([account], [replacement], split);
  expect(householdGoal(replacement, sources, DEMO_SETTINGS).opening).toBe(100000);
});

it('counts protected cash toward emergency reserves only once', () => {
  const reserve: RebalancePlan = { ...account, details: { ...account.details, portfolioPurpose: 'Cash Reserve',
    currentCash: 20000, currentEquity: 0, cashFloor: 20000, targetAnnualReturn: 0 } };
  const emergency: SavingsPlan = { ...home, details: { ...home.details, priority: 'reserve', targetAmount: 20000 } };
  expect(householdGoal(emergency, fundingSources([reserve], [emergency]), DEMO_SETTINGS))
    .toMatchObject({ opening: 20000, required: 0 });
  expect(householdGoal(home, fundingSources([reserve], [home]), DEMO_SETTINGS).error).toMatch(/liquidity/);
});
