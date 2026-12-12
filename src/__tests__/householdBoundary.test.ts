import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { BudgetPlan, GlobalSettings, HousePlan, IncomePlan, RebalancePlan, SavingsPlan } from '@/types/chart';
import { projectIncome, projectSavings } from '@/lib/calculations/retirement';
import { selectHousehold } from '@/lib/householdSelection';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { monthlyPayment, useHouseCalculations } from '@/hooks/useHouseCalculations';
import { usePortfolioLogic } from '@/hooks/usePortfolioLogic';

const base = { lastUpdated: new Date(0), planName: 'Fixture' };
const settings: GlobalSettings = {
  incomes: [], payors: ['A', 'B'], currentAge: 55, retirementAge: 65,
  inflationRate: 0, taxRate: 0, withdrawalRate: .04, returnRate: 0,
  filingStatus: 'MarriedJointly', stateOfResidence: 'TX', dependents: 2
};
const salary: IncomePlan = {
  ...base, id: 'a', planType: 'income', details: {
    income: 120000, payorId: 'A', taxRate: 0, returnRate: 0, balance: 0, raiseRate: 0,
    saveRate: .1, autoEscalateSavings: false, useGlobalSettings: false, timelineYears: 10
  }
};
const goal: SavingsPlan = {
  ...base, id: 's', planType: 'savings', details: {
    goalType: 'income_stream', currentAge: 55, retirementAge: 65, desiredIncome: 402 * 12,
    taxRate: 0, returnRate: 0, currentBalance: 0, useGlobalSettings: false
  }
};
const portfolio: RebalancePlan = {
  ...base, id: 'p', planType: 'rebalance', details: {
    initialPrincipal: 0, currentCash: 0, currentEquity: 1234, mockVix: 15, monthsElapsed: 0,
    targetAnnualReturn: .1, monthlyContribution: 1000,
    assets: [{ id: 'x', type: 'equity', symbol: 'TEST', shares: 10, price: 100 }]
  }
};

describe('independent projections and household boundaries', () => {
  it('agrees in both directions for matched assumptions and preserves an unrounded deposit', () => {
    for (const rate of [0, .07]) {
      const inverse = projectSavings({ ...goal, details: { ...goal.details, returnRate: rate } }, null, [], 2026);
      const forward = projectIncome({ ...salary, details: { ...salary.details, returnRate: rate,
        saveMode: 'fixed', saveAmount: inverse.requiredSavings } }, null, 2026);
      expect(inverse.requiredSavings / 12).toBeCloseTo(rate ? 705.05 : 1005, 2);
      expect(forward.map(row => row.year)).toEqual(inverse.chartData.slice(0, 11).map(row => row.year));
      expect(forward[0]).toMatchObject({ balance: 0, netContribution: 0, employerMatchAmount: 0 });
      expect(forward[10].year).toBe(inverse.chartData[10].year);
      expect(forward[10].conservativeIncome / 12).toBeCloseTo(402, 8);
      expect(inverse.chartData[10].balance).toBeCloseTo(120600);
    }
    const taxed = projectSavings({ ...goal, details: { ...goal.details, desiredIncome: 4800, taxRate: .2 } }, null, [], 2026);
    expect(taxed.targetBalance).toBeCloseTo(150000);
    const extended = projectSavings({ ...goal, details: { ...goal.details, currentAge: 35 } }, null, [], 2026);
    expect(extended.requiredSavings / 12).toBeCloseTo(120600 / 360, 8);
  });

  it('uses holdings and exactly five years of payments and refuses broken links', () => {
    const { result } = renderHook(() => usePortfolioLogic());
    expect(result.current.calculateRebalanceData(portfolio).computedEquity).toBe(1000);
    const target: SavingsPlan = { ...goal, details: { ...goal.details, goalType: 'target_amount',
      targetAmount: 11000, currentBalance: 8800, linkedPortfolioIds: ['p'], timelineYears: 5 } };
    const data = projectSavings(target, null, [portfolio], 2026);
    expect(data.requiredSavings).toBeCloseTo(2000);
    expect(data.chartData).toHaveLength(6);
    expect(data.chartData[5].balance).toBeCloseTo(11000);
    expect(projectSavings(target, null, [], 2026).error).toMatch(/unavailable/);
  });

  it('preserves the legacy baseline, allows explicit empty selection and blocks alternative inclusion', () => {
    const alt = { ...salary, id: 'b', membership: 'variant' as const, sourcePlanId: 'a' };
    const job = { ...salary, id: 'c', membership: 'standalone' as const };
    for (const plans of [[salary], [alt, salary], [job, salary, alt], [salary, job]]) {
      expect(selectHousehold(plans).income).toEqual([salary]);
    }
    expect(selectHousehold([salary], { incomePlanIds: [] }).income).toEqual([]);
    const picked = selectHousehold([salary, alt, job], { incomePlanIds: ['a', 'b', 'c'] });
    expect(picked.income).toEqual([salary, job]);
    expect(picked.issues).toHaveLength(1);
  });

  it('runs the repository’s illustrative tax model once and attributes the result across payors', () => {
    const a = { ...salary, details: { ...salary.details, useGlobalSettings: true, saveRate: 0 } };
    const b = { ...a, id: 'b', details: { ...a.details, payorId: 'B', income: 80000 } };
    const combined = { ...settings, activePlans: { incomePlanIds: ['a', 'b'] } };
    const { result } = renderHook(() => useMasterCalculations());
    const data = result.current.calculateMasterData([a, b], combined)!;
    expect(data.waterfall).toMatchObject({ grossIncome: 200000, taxes: 19000, takeHome: 181000 });
    const budget = renderHook(() => useBudgetCalculations()).result.current;
    const allocated = ['A', 'B'].map(id => budget.calculateBudgetData(
      { ...base, id: 'budget', planType: 'budget', details: { lineItems: [] } }, combined, [a, b], id).waterfall.taxes);
    expect(allocated[0] + allocated[1]).toBeCloseTo(data.waterfall.taxes);
  });

  it('never charges requirements or portfolio assumptions on top of a paycheck and respects observed net', () => {
    const { result } = renderHook(() => useMasterCalculations());
    const plans = [salary, goal, portfolio];
    const data = result.current.calculateMasterData(plans, settings)!;
    expect(data.waterfall.netCashFlow / 12).toBe(9000);
    expect(data.trajectory[0].totalNetWorth).toBeCloseTo(1100 + 12000);
    expect(projectSavings(goal, settings, plans, 2026).requiredSavings / 12 - data.waterfall.preTaxSavings / 12).toBe(5);
    const manual: BudgetPlan = { ...base, id: 'budget', planType: 'budget', details: {
      useGlobalSettings: false, monthlyTakeHome: 7000, lineItems: [] } };
    const observed = result.current.calculateMasterData([...plans, manual], settings)!;
    expect(observed.waterfall.netCashFlow / 12).toBe(7000);
    expect(observed.issues.join(' ')).toMatch(/observed/);
  });

  it('grows a shared account once at its own rate and flags a missing allocation', () => {
    const account = { ...portfolio, details: { ...portfolio.details, assets: [], currentEquity: 100000 } };
    const g = { ...goal, details: { ...goal.details, linkedPortfolioIds: ['p'] } };
    const { result } = renderHook(() => useMasterCalculations());
    const data = result.current.calculateMasterData([account, g, { ...g, id: 's2' }],
      { ...settings, activePlans: { savingsPlanIds: ['s', 's2'] } })!;
    expect(data.totalAssets).toBe(100000);
    expect(data.trajectory[0].totalNetWorth).toBeCloseTo(110000);
    expect(data.issues.join(' ')).toMatch(/share an account/);
  });

  it('keeps the zero-rate mortgage separate from hypothetical extra payments', () => {
    const home: HousePlan = { ...base, id: 'home', planType: 'house', details: {
      status: 'owned', currentValue: 10000, currentLoanBalance: 12000, remainingTermMonths: 12,
      extraMonthlyPayment: 1000, interestRate: 0, annualPropertyTaxRate: 0, appreciationRate: 0 } };
    expect(monthlyPayment(12000, 0, 12)).toBe(1000);
    const rows = renderHook(() => useHouseCalculations()).result.current.calculateHouseData(home, settings);
    expect(rows[6]).toMatchObject({ principalBalance: 6000, scenarioPrincipalBalance: 0 });
    const data = renderHook(() => useMasterCalculations()).result.current.calculateMasterData([home], settings)!;
    expect(data.totalAssets).toBe(-2000);
    expect(data.waterfall.annualCoreBudget).toBe(12000);
    expect(data.trajectory[39].homeEquity).toBe(10000);
  });
});
