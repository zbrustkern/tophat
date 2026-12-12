import { Plan, BudgetPlan, GlobalSettings } from '@/types/chart';
import { useBudgetCalculations } from './useBudgetCalculations';
import { selectHousehold } from '@/lib/householdSelection';
import { portfolioTotal } from '@/lib/portfolioValue';
import { projectIncome } from '@/lib/calculations/retirement';
import { annualCashFlow } from '@/lib/calculations/cashFlow';
import { useHouseCalculations } from './useHouseCalculations';

export interface MasterTrajectoryPoint {
  year: number;
  age: number;
  income: number;
  takeHome: number;
  expenses: number;
  preTaxSavings: number;
  postTaxSavings: number;
  netCashFlow: number;
  savingsBalance: number;
  homeEquity: number;
  totalNetWorth: number;
}

export function useMasterCalculations() {
  const { calculateBudgetData } = useBudgetCalculations();
  const { calculateHouseData } = useHouseCalculations();

  function calculateMasterData(plans: Plan[], settings: GlobalSettings | null) {
    if (!settings) return null;
    const selected = selectHousehold(plans, settings.activePlans);
    const budget: BudgetPlan = selected.budget ?? {
      id: '', planType: 'budget', planName: '', lastUpdated: new Date(0), details: { lineItems: [] }
    };
    const { waterfall, issues, incomeSource, incomeKnown, manual } = calculateBudgetData(budget, settings, plans);
    const year = new Date().getFullYear();
    const estimate = selected.income.length === 1
      ? selected.income[0].details : undefined;
    const currentAge = estimate?.useGlobalSettings === false ? estimate.currentAge ?? settings.currentAge : settings.currentAge;
    const workingYears = estimate?.timelineYears ?? Math.max(0, settings.retirementAge - settings.currentAge);
    const home = selected.house ? calculateHouseData(selected.house, settings, 480) : [];
    const accounts = selected.portfolios.map(p => ({
      name: p.planName, value: portfolioTotal(p.details), rate: p.details.targetAnnualReturn ?? settings.returnRate
    }));
    const allocations = accounts.map(({ name, value }) => ({ name, value }));
    const opening = selected.income.reduce((sum, p) => sum + p.details.balance, 0);
    if (accounts.length && opening) issues.push('Portfolio balances replace the opening balances in Income.');
    if (!accounts.length && opening) allocations.push({ name: 'Invested Wealth (Baseline)', value: opening });
    if (home.length) allocations.push({ name: 'Home equity', value: home[0].equity });
    const totalAssets = allocations.reduce((sum, a) => sum + a.value, 0);
    if (!selected.budget) issues.push('No budget selected. Regular bills may be missing.');
    if (selected.savings.length || selected.college.length) {
      issues.push('Goals are targets. Only selected accounts and payroll savings are projected. Goal deposits and withdrawals are excluded.');
    }
    const streams = selected.income.map(plan => {
      const details = accounts.length ? { ...plan.details, balance: 0 } : plan.details;
      return { plan, rows: projectIncome({ ...plan, details }, settings, year, Math.min(40, workingYears)) };
    });
    const trajectory: MasterTrajectoryPoint[] = [];
    for (let i = 0; i < 40; i++) {
      const checks = streams.flatMap(({ plan, rows }) => rows[i] ? [{ plan, row: rows[i] }] : []);
      const flow = i === 0 ? waterfall : annualCashFlow(checks, i < workingYears ? settings : null,
        i < workingYears ? budget : undefined, waterfall.annualCoreBudget);
      // One path per selected asset. A goal referencing an account adds no second asset.
      let savingsBalance = accounts.reduce((sum, a) => sum + a.value * (1 + a.rate) ** (i + 1), 0);
      for (const { plan, rows } of streams) {
        const end = rows[rows.length - 1];
        const rate = plan.details.useGlobalSettings === false ? plan.details.returnRate : settings.returnRate;
        savingsBalance += rows[i]?.balance ?? (end?.balance ?? (accounts.length ? 0 : plan.details.balance)) *
          (1 + rate) ** (i + 1 - rows.length);
      }
      const homeEquity = home[(i + 1) * 12]?.equity ?? home[home.length - 1]?.equity ?? 0;
      trajectory.push({
        year: year + i + 1, age: currentAge + i + 1,
        income: flow.grossIncome, takeHome: flow.takeHome, expenses: flow.annualCoreBudget,
        preTaxSavings: flow.preTaxSavings, postTaxSavings: flow.postTaxSavings,
        netCashFlow: flow.netCashFlow, savingsBalance, homeEquity, totalNetWorth: savingsBalance + homeEquity
      });
    }
    return { waterfall, totalAssets, allocations, trajectory, issues, selected, incomeSource, incomeKnown, manual };
  }
  return { calculateMasterData };
}
