import { Plan, BudgetPlan, GlobalSettings } from '@/types/chart';
import { useBudgetCalculations } from './useBudgetCalculations';
import { selectHousehold } from '@/lib/householdSelection';
import { portfolioTotal } from '@/lib/portfolioValue';
import { projectIncome } from '@/lib/calculations/retirement';
import { retirementPreview } from '@/lib/dashboardPlans';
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
    const selected = selectHousehold(plans, settings.activePlans, settings.goalShares);
    const budget: BudgetPlan = selected.budget ?? {
      id: '', planType: 'budget', planName: '', lastUpdated: new Date(0), details: { lineItems: [] }
    };
    const { cashIssues, modeledChecks, waterfall, issues, incomeSource, incomeKnown, manual, transfers } = calculateBudgetData(budget, settings, plans);
    const year = new Date().getFullYear();
    const estimate = selected.income.length === 1
      ? selected.income[0].details : undefined;
    const currentAge = estimate?.useGlobalSettings === false ? estimate.currentAge ?? settings.currentAge : settings.currentAge;
    const householdYears = Math.max(0, settings.retirementAge - settings.currentAge);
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
      const rows = projectIncome({ ...plan, details }, settings, year);
      if (!rows.length) issues.push('Check projection assumptions for ' + plan.planName + '.');
      return { plan, rows };
    });
    const retirement = retirementPreview(selected, settings, year, streams[0]?.rows);
    const lastPayYear = streams.length ? Math.max(0, ...streams.map(s => s.rows.length - 1)) : householdYears;
    const trajectory: MasterTrajectoryPoint[] = [];
    for (let i = 0; i < 40; i++) {
      const elapsed = i + 1;
      const checks = streams.flatMap(({ plan, rows }) => rows[elapsed] ? [{ plan, row: rows[elapsed] }] : []);
      // After all jobs stop, an empty paycheck list must not revive the Settings salary.
      const working = streams.length ? checks.length > 0 : elapsed <= householdYears;
      const flow = i === 0 ? waterfall : annualCashFlow(checks, working ? settings : null,
        working ? budget : undefined, waterfall.annualCoreBudget);
      let savingsBalance = accounts.reduce((sum, a) => sum + a.value * (1 + a.rate) ** elapsed, 0);
      for (const { plan, rows } of streams) {
        const end = rows.at(-1);
        if (!end) continue;
        const rate = plan.details.useGlobalSettings === false ? plan.details.returnRate : settings.returnRate;
        savingsBalance += rows[elapsed]?.balance ?? end.balance * (1 + rate) ** (elapsed - (rows.length - 1));
      }
      const homeEquity = home[(i + 1) * 12]?.equity ?? home[home.length - 1]?.equity ?? 0;
      trajectory.push({
        year: year + i + 1, age: currentAge + i + 1,
        income: flow.grossIncome, takeHome: flow.takeHome, expenses: flow.annualCoreBudget,
        preTaxSavings: flow.preTaxSavings, postTaxSavings: flow.postTaxSavings,
        netCashFlow: flow.netCashFlow, savingsBalance, homeEquity, totalNetWorth: savingsBalance + homeEquity
      });
    }
    const openingPoint = {
      year, age: currentAge, totalNetWorth: totalAssets,
      homeEquity: home[0]?.equity ?? 0, savingsBalance: totalAssets - (home[0]?.equity ?? 0)
    };
    // Use the exact plotted point. Never substitute the chart's final year for a later retirement.
    const milestone = streams.length && streams.every(s => s.rows.length) && lastPayYear <= trajectory.length
      ? (lastPayYear === 0 ? openingPoint : trajectory[lastPayYear - 1]) : null;
    return { cashIssues, modeledChecks, waterfall, totalAssets, allocations, trajectory, issues, selected, incomeSource, incomeKnown, manual, transfers,
      retirement, openingPoint, milestone };
  }
  return { calculateMasterData };
}
