import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import { DEMO_SETTINGS } from '@/lib/demoEngine';
import { nextDollarContext } from '@/lib/nextDollarContext';
import { calculateTaxes } from '@/lib/taxes/engine';
import type { BudgetPlan, HouseholdCommitment, IncomePlan, Plan, RebalancePlan, SavingsPlan } from '@/types/chart';

const asOf = '2026-12-12';
const base = { lastUpdated: new Date(0), membership: 'baseline' as const, planName: 'Fixture' };
const pay: IncomePlan = { ...base, id: 'a', planType: 'income', details: {
  income: 120000, saveRate: 0, raiseRate: 0, taxRate: .2, returnRate: 0, balance: 0, timelineYears: 2, autoEscalateSavings: false
} };
const spouse = { ...pay, id: 'b', details: { ...pay.details, income: 80000 } };
const budget: BudgetPlan = { ...base, id: 'budget', planType: 'budget', details: {
  lineItems: [{ id: 'b', bill: 'All bills', monthlyAmount: 5000, payorId: 'Joint', category: 'Other', company: '' }]
} };
const observed: BudgetPlan = { ...budget, details: { ...budget.details, useGlobalSettings: false, monthlyTakeHome: 7000 } };
const fund: RebalancePlan = { ...base, id: 'fund', planType: 'rebalance', details: {
  currentEquity: 100000, currentCash: 0, targetAnnualReturn: .1, initialPrincipal: 100000,
  monthlyContribution: 500, monthsElapsed: 0, mockVix: 15, taxType: 'taxable'
} };
const goal: SavingsPlan = { ...base, id: 'goal', planType: 'savings', details: {
  currentBalance: 0, goalType: 'income_stream', currentAge: 63, retirementAge: 65, taxType: 'postTax',
  linkedPortfolioIds: ['fund'], returnRate: 0, taxRate: 0, useGlobalSettings: false, desiredIncome: 6000
} };
const deposit: HouseholdCommitment = { proposalId: 'one', sourceId: 'a', status: 'active', channel: 'payroll',
  effectiveDate: '2026-12-01', endDate: '2027-11-01', preTax: true, kind: 'deposit', grossMonthly: 500, label: 'Save' };
const draw: HouseholdCommitment = { ...deposit, proposalId: 'two', destinationAccountId: 'fund', kind: 'withdrawal',
  channel: 'bank', sourceId: 'fund', effectiveDate: '2027-11-01', endDate: undefined, grossMonthly: 30000, label: 'Home' };
const settings = { ...DEMO_SETTINGS, activePlans: {}, incomes: [], returnRate: 0 };
function project(plans: Plan[], commitments: HouseholdCommitment[] = []) {
  return renderHook(() => useMasterCalculations()).result.current.calculateMasterData(plans, { ...settings, commitments }, asOf)!;
}

it('applies modeled payroll before the one household tax estimate and never rewrites Income', () => {
  const plans = [pay, spouse, budget];
  const before = project(plans);
  const after = project(plans, [deposit]);
  const delta = calculateTaxes(200000, 'MarriedJointly', 'TX', 2).totalTax - calculateTaxes(194000, 'MarriedJointly', 'TX', 2).totalTax;
  expect(before.waterfall.netCashFlow - after.waterfall.netCashFlow).toBe(6000 - delta);
  expect(after.trajectory[0].netCashFlow).toBe(after.waterfall.netCashFlow);
  expect(after.trajectory[1].netCashFlow).toBe(before.trajectory[1].netCashFlow);
  expect(after.milestone?.savingsBalance).toBe(6000);
  expect(nextDollarContext(after, plans, settings, asOf).jobs[0].annualScheduled).toBe(6000);
  expect(pay.details.saveRate).toBe(0);
});

it('keeps the observed input intact and applies only the incremental cost until pay changes', () => {
  const record = { ...deposit, marginalRate: .24, observedNet: 7000 };
  const current = project([pay, observed], [record]);
  expect(current.waterfall.netCashFlow / 12).toBe(1620);
  expect(current.bridge).toBe(380);
  expect(current.issues.join(' ')).toMatch(/Update observed pay/);
  expect(observed.details.monthlyTakeHome).toBe(7000);
  const changed = project([pay, { ...observed, details: { ...observed.details, monthlyTakeHome: 6620 } }], [record]);
  expect(changed.waterfall.netCashFlow / 12).toBe(1620);
  expect(changed.cashIssues.join(' ')).toMatch(/Observed pay changed/);
});

it('withdraws only on confirmation, then compounds remaining assets into the retirement milestone', () => {
  const plans = [pay, fund, goal, budget];
  const before = project(plans);
  const after = project(plans, [draw]);
  expect(before.milestone?.savingsBalance).toBeCloseTo(121000);
  expect(after.trajectory[0].savingsBalance).toBeCloseTo(80000);
  expect(after.milestone?.savingsBalance).toBeCloseTo(88000);
  expect(after.goalResults[0].projected).toBeCloseTo(88000);
  expect(after.waterfall.netCashFlow).toBe(before.waterfall.netCashFlow);
  expect(project(plans, [{ ...draw, status: 'reversed' }]).trajectory).toEqual(before.trajectory);
  expect(fund.details.currentEquity).toBe(100000);
});

it('caps a draw at available assets, reports shortfalls, and orders deposits before same-month draws', () => {
  const account = { ...fund, details: { ...fund.details, cashFloor: 10000, targetAnnualReturn: 0 } };
  const bank: HouseholdCommitment = { ...deposit, kind: 'deposit', channel: 'bank', sourceId: budget.id, destinationAccountId: 'fund' };
  const after = project([account, observed], [{ ...draw, grossMonthly: 100000 }, bank]);
  expect(after.timeline.paths[0].shortfalls[0].amount).toBeCloseTo(4000);
  expect(after.timeline.monthly[11].assets).toBe(10000);
  expect(after.cashIssues.join(' ')).toMatch(/short by/);
  expect(after.waterfall.netCashFlow / 12).toBe(1500);
  const hook = renderHook(() => useBudgetCalculations()).result.current;
  const config = { ...settings, commitments: [bank] };
  expect(hook.calculateBudgetData(observed, config, [account, observed], 'All', asOf).waterfall).toEqual(after.waterfall);
  expect(hook.calculateBudgetData({ ...observed, id: 'other' }, config, [account, observed], 'All', asOf).bank).toBe(0);
});

it('uses a single filing unit across a midyear salary change and returns to the original job after the end', () => {
  const change: HouseholdCommitment = { ...deposit, kind: 'job', effectiveDate: '2027-06-01', grossMonthly: 11000 };
  const after = project([pay, spouse, budget], [change]);
  expect(after.waterfall.grossIncome).toBe(200000);
  expect(after.trajectory[0].income).toBe(206000);
  expect(after.trajectory[0].takeHome).toBe(206000 - calculateTaxes(206000, 'MarriedJointly', 'TX', 2).totalTax);
  expect(after.trajectory[1].income).toBe(200000);
  const permanent = project([pay, budget], [{ ...change, endDate: undefined }]);
  expect(permanent.cashIssues).toEqual([]);
  expect(permanent.trajectory[2].income).toBe(0);
});

it('counts linked payroll principal and employer match once across wealth and a named goal', () => {
  const account = { ...fund, details: { ...fund.details, targetAnnualReturn: 0 } };
  const r = project([pay, budget, account, goal], [{ ...deposit, destinationAccountId: 'fund', goalId: 'goal', matchMonthly: 50 }]);
  expect(r.milestone?.savingsBalance).toBe(106600);
  expect(r.goalResults[0].projected).toBe(106600);
  expect(r.goalResults[0].required).toBeCloseTo((150000 - 106600) / 24);
});

it('detects future overlap even when today’s annual payroll is under the limit', () => {
  const r = project([pay, budget], [{ ...deposit, payrollCeiling: 6500 },
    { ...deposit, proposalId: 'later', effectiveDate: '2027-05-01' }]);
  expect(r.waterfall.preTaxSavings).toBe(6000);
  expect(r.cashIssues.join(' ')).toMatch(/exceeds a confirmed annual ceiling/);
});

it('preserves future raises and savings escalation after the new pay anniversary', () => {
  const rising = { ...pay, details: { ...pay.details, raiseRate: .1, saveRate: .1, autoEscalateSavings: true, escalationRate: .02 } };
  const change: HouseholdCommitment = { ...deposit, kind: 'job', endDate: undefined, grossMonthly: 11000 };
  const after = project([rising, budget], [change]);
  expect(after.trajectory[0].income).toBe(132000);
  expect(after.trajectory[1].income).toBeCloseTo(145200);
  expect(after.trajectory[1].preTaxSavings).toBeCloseTo(145200 * .12);
  expect(after.milestone!.savingsBalance).toBeCloseTo(132000 * .1 + 145200 * .12);
  expect(after.milestone!.savingsBalance).toBeGreaterThan(project([rising, budget]).milestone!.savingsBalance);
});

it('keeps the single-paycheck hero on the dated schedule and reopens the gap on reversal', () => {
  const income = { ...pay, details: { ...pay.details, timelineYears: 10, saveRate: .1 } };
  const target = { ...goal, details: { ...goal.details, linkedPortfolioIds: [], comparisonIncomeId: pay.id,
    currentAge: 38, retirementAge: 48, withdrawalRate: .04, desiredIncome: 402 * 12 } };
  const plans = [income, budget, target];
  const raise = { ...deposit, grossMonthly: 5, endDate: '2036-11-01' };
  const before = project(plans).retirement!;
  expect(before.end.conservativeIncome / 12).toBeCloseTo(400);
  expect(before.gap).toBeCloseTo(5);
  const after = project(plans, [raise]).retirement!;
  expect(after.end.conservativeIncome / 12).toBeCloseTo(402);
  expect(after.first.netContribution / 12).toBeCloseTo(1005);
  expect(after.gap).toBeCloseTo(0);
  expect(project(plans, [{ ...raise, endDate: deposit.endDate }]).retirement?.gap).toBeCloseTo(4.5);
  expect(project(plans, [{ ...raise, status: 'reversed' }]).retirement).toEqual(before);
});

it('excludes reserves, unrelated goals and debt from the hero while counting a pay change', () => {
  const income = { ...pay, details: { ...pay.details, saveRate: .1 } };
  const reserve = { ...goal, details: { ...goal.details, goalType: 'target_amount' as const, linkedPortfolioIds: [] } };
  const bank = { ...deposit, sourceId: budget.id, channel: 'bank' as const };
  const after = project([income, budget, reserve], [
    { ...bank, kind: 'liquidity' }, { ...bank, proposalId: 'debt', kind: 'debt' },
    { ...deposit, proposalId: 'reserve', goalId: reserve.id },
    { ...deposit, proposalId: 'job', kind: 'job', grossMonthly: 12000 },
  ]);
  expect(after.retirement?.end.balance).toBeCloseTo(26400);
  expect(after.retirement?.first.netContribution).toBeCloseTo(14400);
  expect(after.milestone?.savingsBalance).toBeCloseTo(38400);
  expect(project([income, budget, fund], [deposit]).retirement).toBeNull();
});
