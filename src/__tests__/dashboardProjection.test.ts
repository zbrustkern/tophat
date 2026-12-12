import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { projectIncome } from '@/lib/calculations/retirement';
import { retirementPreview } from '@/lib/dashboardPlans';
import { DEMO_PLANS, DEMO_SETTINGS } from '@/lib/demoEngine';
import type { GlobalSettings, IncomePlan, RebalancePlan } from '@/types/chart';

function calculateMasterData(...args: Parameters<ReturnType<typeof useMasterCalculations>['calculateMasterData']>) {
  return renderHook(useMasterCalculations).result.current.calculateMasterData(...args);
}
const year = new Date().getFullYear();
const settings: GlobalSettings = {
  ...DEMO_SETTINGS, currentAge: 40, retirementAge: 42, returnRate: 0,
  activePlans: {}, incomes: [{ payorId: 'Joint', amount: 999999 }]
};
const job = (id: string, timelineYears: number, balance = 0): IncomePlan => ({
  id, planType: 'income', planName: id, lastUpdated: new Date(0), membership: 'baseline',
  details: {
    timelineYears, income: 12000, saveRate: .1, taxRate: 0, balance, autoEscalateSavings: false,
    returnRate: 0, raiseRate: 0, useGlobalSettings: false, employerMatchLimit: .1, employerMatchRate: .5
  }
});

describe('Household projection and dashboard summary', () => {
  it('values demo holdings once, excludes the displaced salary opening and uses the plotted milestone', () => {
    const data = calculateMasterData(DEMO_PLANS, DEMO_SETTINGS)!;
    expect(data.retirement).toBeNull();
    expect(retirementPreview(data.selected, DEMO_SETTINGS, year)).toBeNull();
    expect(data.openingPoint).toMatchObject({ year, savingsBalance: 1250000, homeEquity: 400000, totalNetWorth: 1650000 });
    expect(data.milestone).toBe(data.trajectory[23]);
    expect(data.milestone?.year).toBe(year + 24);
    const contributions = projectIncome({ ...data.selected.income[0], details: {
      ...data.selected.income[0].details, balance: 0
    } }, DEMO_SETTINGS, year);
    const amount = 1250000 * 1.08 ** 24 + contributions[24].balance;
    expect(data.milestone?.savingsBalance).toBeCloseTo(amount);
    expect(data.milestone?.totalNetWorth).toBeCloseTo(amount + data.trajectory[23].homeEquity);
    expect(data.selected.income[0].details.balance).toBe(150000);
  });

  it('combines account-specific growth with deposits, leaving account eligibility unresolved', () => {
    const account = (id: string, rate: number): RebalancePlan => ({
      id, planType: 'rebalance', planName: id, lastUpdated: new Date(0), membership: 'baseline',
      details: { currentEquity: 1000, currentCash: 0, initialPrincipal: 0, mockVix: 0, monthsElapsed: 0,
        monthlyContribution: 400, targetAnnualReturn: rate }
    });
    const data = calculateMasterData([job('A', 1, 90000), account('P1', .1), account('P2', .2)], settings)!;
    expect(data.openingPoint.savingsBalance).toBe(2000);
    expect(data.milestone?.savingsBalance).toBeCloseTo(1100 + 1200 + 1800);
    expect(data.trajectory[1].savingsBalance).toBeCloseTo(1210 + 1440 + 1800);
    expect(data.retirement).toBeNull();
  });

  it('ends payroll, deposits and match per job, keeps compounding, and never revives Settings pay', () => {
    const early = job('A', 1, 500);
    early.details.returnRate = .10;
    const late = job('B', 3);
    const data = calculateMasterData([early, late], settings)!;
    const points = data.trajectory.slice(0, 4);
    expect(points.map(p => p.income)).toEqual([24000, 12000, 12000, 0]);
    expect(points.map(p => p.preTaxSavings)).toEqual([2400, 1200, 1200, 0]);
    expect(points.map(p => p.takeHome)).toEqual([21600, 10800, 10800, 0]);
    const retired = projectIncome(early, settings, year)[1].balance;
    expect(points[2].savingsBalance).toBeCloseTo(retired * 1.1 ** 2 + 5400);
    expect(points[3].savingsBalance).toBeCloseTo(retired * 1.1 ** 3 + 5400);
    expect(data.milestone).toBe(points[2]);
  });

  it('keeps a zero-horizon opening with no payment or phantom working year', () => {
    const now = job('now', 0, 120000);
    const rows = projectIncome(now, settings, year);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ year, balance: 120000, conservativeIncome: 4800, netContribution: 0, employerMatchAmount: 0 });
    const data = calculateMasterData([now], settings)!;
    expect(data.retirement?.end).toEqual(rows[0]);
    expect(data.retirement?.gap).toBeNull();
    expect(data.milestone).toBe(data.openingPoint);
    expect(data.waterfall.grossIncome).toBe(0);
    expect(data.trajectory[0]).toMatchObject({ income: 0, savingsBalance: 120000 });
    const mixed = calculateMasterData([now, job('second', 1)], settings)!;
    expect(mixed.waterfall.grossIncome).toBe(12000);
    expect(mixed.trajectory[0].savingsBalance).toBe(121800);
    expect(mixed.trajectory[1].income).toBe(0);
  });

  it('uses the common retirement date for an inherited schedule without an explicit horizon', () => {
    const inherited = job('A', 9, 120000);
    delete inherited.details.timelineYears;
    inherited.details.useGlobalSettings = true;
    const data = calculateMasterData([inherited], { ...settings, retirementAge: 40 })!;
    expect(data.retirement?.end.year).toBe(year);
    expect(data.retirement?.end.conservativeIncome).toBe(4800);
    expect(data.trajectory[1].income).toBe(0);
  });
});
