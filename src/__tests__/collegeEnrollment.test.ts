import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCollegeCalculations } from '@/hooks/usePlanCalculations';
import type { CollegeDetails, CollegePlan, GlobalSettings, RebalancePlan } from '@/types/chart';
import { calculateCollegeData, resolveCollegeInputs } from '@/lib/calculations/college';
import { effectiveMonthlyRate, projectMonthlyBalance, solveMonthlyDeposit } from '@/lib/math/schedule';

const plan: CollegePlan = {
  id: 'college-a', planName: 'Test 529', planType: 'college', lastUpdated: new Date('2026-01-15'),
  details: { calculationMode: 'goal', childAge: 8, collegeAge: 18, currentBalance: 0,
    returnRate: 0, monthlyContribution: 100, targetAmount: 60000, useGlobalSettings: false }
};

describe('College enrollment', () => {
  it('projects the entered deposit to enrollment before withdrawals', () => {
    const { result } = renderHook(useCollegeCalculations);
    const project = (deposit: number) => result.current.calculateCollegeData({
      ...plan, details: { ...plan.details, monthlyContribution: deposit }
    });
    expect([project(100).finalTargetAmount, project(500).finalTargetAmount]).toEqual([12000, 60000]);
  });
});

const onDate = '2026-01-15';
function calculate(details: Partial<CollegeDetails> = {}) {
  return calculateCollegeData({ ...plan, details: { ...plan.details, targetDollarBasis: 'enrollment', ...details } }, null, [], onDate);
}

describe('level month-end deposits', () => {
  it('places each of two deposits after growth, and recovers it in reverse', () => {
    expect(projectMonthlyBalance(0, 100, 0.01, 2)).toBeCloseTo(201, 11);
    expect(solveMonthlyDeposit(0, 201, 0.01, 2)).toBeCloseTo(100, 11);
  });
  it('keeps precision when converting an annual return and solving in reverse', () => {
    const rate = effectiveMonthlyRate(0.07);
    expect(projectMonthlyBalance(0, 1000, rate, 120)).toBeCloseTo(171051.73, 2);
    const solved = solveMonthlyDeposit(0, 120600, rate, 120)!;
    expect(solved).toBeCloseTo(705.05, 2);
    expect(projectMonthlyBalance(0, solved, rate, 120)).toBeCloseTo(120600, 8);
    const loss = effectiveMonthlyRate(-0.1);
    expect(projectMonthlyBalance(1000, solveMonthlyDeposit(1000, 5000, loss, 120)!, loss, 120)).toBeCloseTo(5000, 8);
  });
});

describe('College calculation adapter', () => {
  it('solves enrollment dollars while preserving a real planned deposit and its gap', () => {
    const baseline = calculate({ calculationMode: 'contribution' });
    const whatIf = calculate({ calculationMode: 'contribution', targetAmount: 60120 });
    expect(baseline.requiredMonthlyContribution).toBe(500);
    expect(baseline.plannedMonthlyContribution).toBe(100);
    expect(baseline.monthlyGap).toBe(400);
    expect(baseline.shortfall).toBe(48000);
    expect(whatIf.requiredMonthlyContribution! - baseline.requiredMonthlyContribution!).toBe(1);
    expect(whatIf.enrollmentBalance).toBe(60120);
    expect(baseline.chartData).toHaveLength(11);
    expect(baseline.chartData[0].date).toBe(onDate);
    expect(baseline.chartData.at(-1)).toMatchObject({ date: '2036-01-31', balance: 60000 });
    expect(baseline.householdChartData).toHaveLength(41);
    expect(baseline.householdChartData[14].balance).toBe(0);
  });
  it('handles fully funded targets and enrollment now', () => {
    expect(calculate({ currentBalance: 80000, calculationMode: 'contribution' }).requiredMonthlyContribution).toBe(0);
    const today = calculate({ calculationMode: 'contribution', childAge: 18, currentBalance: 2000 });
    expect(today.chartData).toHaveLength(1);
    expect(today.enrollmentBalance).toBe(2000);
    expect(today.requiredMonthlyContribution).toBe(null);
    expect(today.shortfall).toBe(58000);
  });
  it.each([
    { childAge: -1 }, { collegeAge: 7 }, { collegeAge: Infinity }, { returnRate: -1 },
    { targetAmount: NaN }, { monthlyContribution: -2 }, { returnRate: Number.MAX_VALUE },
    { projectionDate: '2026-02-30' }, { projectionDate: 'n/a' }
  ])('rejects invalid inputs %j without making a numeric forecast', details => {
    const result = calculate(details);
    expect(result.error).toBeTruthy();
    expect(result.chartData).toEqual([]);
  });
  it('preserves legacy inflation once and discloses the assumption', () => {
    const result = calculateCollegeData({ ...plan, details: { ...plan.details, calculationMode: 'contribution' } });
    expect(result.projectedTarget).toBeCloseTo(60000 * Math.pow(1.05, 10), 8);
    expect(result.chartData.at(-1)!.balance).toBeCloseTo(result.projectedTarget, 8);
    expect(result.warnings.join(' ')).toMatch(/legacy.*5%/);
  });
  it('resolves selected portfolio assets and falls back to manual if a link is missing or a variant', () => {
    const portfolio: RebalancePlan = {
      id: '529', planName: '529', planType: 'rebalance', lastUpdated: new Date(),
      details: { currentCash: 20, currentEquity: 50, assets: [{ id: 'x', symbol: 'X', type: 'equity', price: 100, shares: 10 }] } as RebalancePlan['details']
    };
    const linkedPlan = { ...plan, details: { ...plan.details, currentBalance: 300, linkedPortfolioIds: ['529'], useGlobalSettings: true } };
    const settings = { returnRate: .025 } as GlobalSettings;
    const resolved = resolveCollegeInputs(linkedPlan, settings, [portfolio], onDate);
    expect(resolved.inputs).toMatchObject({ openingBalance: 1000, annualReturn: 0.025, asOfDate: onDate });
    for (const linked of [[], [{ ...portfolio, membership: 'variant' as const }]]) {
      const missing = resolveCollegeInputs(linkedPlan, settings, linked, onDate);
      expect(missing.inputs.openingBalance).toBe(300);
      expect(missing.warnings.join(' ')).toMatch(/manual/);
    }
  });
});
