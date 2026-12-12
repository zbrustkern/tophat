import type { GlobalSettings, IncomePlan, Plan, SavingsPlan, SavingsChartData, IncomeChartData } from '@/types/chart';
import { DISASTERS, type DisasterType } from '@/lib/simulators/disasters';
import { calculateTaxes } from '@/lib/taxes/engine';
import { portfolioTotal } from '@/lib/portfolioValue';
import { effectiveMonthlyRate, projectMonthlyBalance, solveMonthlyDeposit } from '@/lib/math/schedule';

export function getEffectiveBalance(ids: string[] | undefined, manual: number, plans?: Plan[]) {
  if (!ids?.length || !plans) return manual;
  const linked = plans.filter(p => p.planType === 'rebalance' && p.membership !== 'variant' && ids.includes(p.id));
  if (linked.length !== new Set(ids).size) return manual;
  return linked.reduce((sum, p) => sum + (p.planType === 'rebalance' ? portfolioTotal(p.details) : 0), 0);
}

export function retirementIncome(balance: number, withdrawalRate: number, taxRate = 0) {
  return balance * withdrawalRate * (1 - taxRate);
}

export function incomeYears(plan: IncomePlan, settings: GlobalSettings | null | undefined) {
  const inherited = plan.details.useGlobalSettings !== false && settings;
  return plan.details.timelineYears ?? (inherited ? Math.max(0, inherited.retirementAge - inherited.currentAge) : 25);
}

// Match Savings: index zero is today's balance, with no payroll, growth or deposit.
// Index i > 0 contains flows during year i and the closing balance after 12 deposits.
export function projectIncome(plan: IncomePlan, settings: GlobalSettings | null | undefined, year: number, horizon?: number) {
  const d = plan.details;
  const inherited = d.useGlobalSettings !== false ? settings : null;
  const rate = inherited?.returnRate ?? d.returnRate;
  const withdrawal = inherited?.withdrawalRate ?? d.withdrawalRate ?? .04;
  const years = horizon ?? incomeYears(plan, settings);
  if (!Number.isInteger(years) || years < 0 || years > 120 || !Number.isFinite(d.raiseRate) ||
      withdrawal <= 0 || withdrawal > 1 || (!inherited && (!Number.isFinite(d.taxRate) || d.taxRate < 0 || d.taxRate > 1))) return [];
  if (!Number.isFinite(d.balance) || d.balance < 0 || !Number.isFinite(withdrawal) ||
      !Number.isFinite(rate) || rate <= -1) return [];
  const rows: IncomeChartData[] = [{
    year, balance: d.balance, conservativeIncome: retirementIncome(d.balance, withdrawal),
    income: 0, takeHome: 0, netContribution: 0, employerMatchAmount: 0, capitalIncome: 0,
    raiseRate: 0, saveRate: 0, taxRate: 0, portfolioReturn: 0
  }];
  let pay = d.income;
  let savings = d.saveRate;
  let balance = d.balance;
  const disaster = d.disasterConfig;
  // Repeated renders of a comparison must not draw a different shock.
  const start = disaster?.startYear === 'random'
    ? plan.id.split('').reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) % 20, 0) + 1
    : disaster?.startYear;
  const profile = disaster?.active ? DISASTERS[disaster.type as DisasterType] : undefined;

  for (let i = 0; i < Math.min(120, years); i++) {
    const shock = profile?.shocks.find(s => i === (start ?? 0) + s.yearOffset);
    const growth = shock?.returnModifier ?? rate;
    if (!Number.isFinite(growth) || growth <= -1 || !Number.isFinite(pay) || pay < 0) return [];
    const deposit = Math.max(0, Math.min(pay, d.saveMode === 'fixed' ? d.saveAmount ?? 0 : savings * pay));
    if (!Number.isFinite(deposit)) return [];
    const fraction = pay ? deposit / pay : 0;
    const taxable = d.taxType === 'postTax' ? pay : pay - deposit;
    const taxes = inherited
      ? calculateTaxes(taxable, inherited.filingStatus ?? 'Single', inherited.stateOfResidence ?? 'TX', inherited.dependents).totalTax
      : taxable * d.taxRate;
    const match = Math.min(fraction, d.employerMatchLimit ?? 0) * pay * (d.employerMatchRate ?? 0);
    try {
      balance = projectMonthlyBalance(balance, (deposit + match) / 12, effectiveMonthlyRate(growth), 12);
    } catch { return []; }
    rows.push({
      year: year + i + 1, income: pay, takeHome: pay - deposit - taxes, raiseRate: d.raiseRate,
      saveRate: fraction, taxRate: taxable ? taxes / taxable : 0, netContribution: deposit,
      portfolioReturn: growth, balance, capitalIncome: balance * growth,
      conservativeIncome: retirementIncome(balance, withdrawal), employerMatchAmount: match
    });
    pay *= 1 + d.raiseRate;
    if (d.autoEscalateSavings !== false) savings = Math.min(1, savings + (d.escalationRate ?? .01));
  }
  return rows;
}

export function savingsAssumptions(plan: SavingsPlan, settings: GlobalSettings | null | undefined) {
  const d = plan.details;
  const inherited = d.useGlobalSettings !== false ? settings : null;
  const incomeGoal = d.goalType === 'income_stream' || (!d.goalType && d.desiredIncome !== undefined);
  const age = inherited?.currentAge ?? d.currentAge ?? 30;
  const end = inherited?.retirementAge ?? d.retirementAge ?? 65;
  const years = incomeGoal ? end - age : d.timelineYears ?? 5;
  const annual = inherited?.returnRate ?? d.returnRate;
  const draw = inherited?.withdrawalRate ?? d.withdrawalRate ?? .04;
  const baseTax = inherited?.taxRate ?? d.taxRate ?? 0;
  const tax = d.taxType === 'postTax' ? 0 : Math.max(0, baseTax +
    (d.futureTaxRateScenario === 'higher' ? .1 : d.futureTaxRateScenario === 'lower' ? -.1 : 0));
  const target = incomeGoal ? (d.desiredIncome ?? 0) / retirementIncome(1, draw, tax) : d.targetAmount ?? 0;
  return { incomeGoal, age, years, annual, draw, tax, target };
}

export function projectSavings(plan: SavingsPlan, settings: GlobalSettings | null | undefined, plans: Plan[] | undefined, year: number) {
  const d = plan.details;
  const { incomeGoal, age, years, annual, draw, tax, target } = savingsAssumptions(plan, settings);
  const opening = getEffectiveBalance(d.linkedPortfolioIds, d.currentBalance, plans);
  const invalid = (error: string) => ({ chartData: [] as SavingsChartData[], requiredSavings: 0, error, targetBalance: 0, taxRate: tax });
  if (!Number.isInteger(years) || years < 0 || years > 120 || (incomeGoal && (draw <= 0 || draw > 1 || tax >= 1))) {
    return invalid('Check the timeline, withdrawal rate and retirement tax assumptions.');
  }
  if (d.linkedPortfolioIds?.some(id => !plans?.some(p => p.id === id && p.planType === 'rebalance' && p.membership !== 'variant'))) {
    return invalid('A linked portfolio is unavailable. Relink it or unlink it to use your manual balance.');
  }
  try {
    const monthly = effectiveMonthlyRate(annual);
    const payment = solveMonthlyDeposit(opening, target, monthly, years * 12);
    if (payment === null) return invalid('The target is due now. Immediate gap $' + (target - opening).toFixed(2));
    const chartData: SavingsChartData[] = [];
    let balance = opening;
    const duration = incomeGoal ? Math.max(years, 95 - age) : years;
    if (duration > 120) return invalid('Check the current age.');
    for (let i = 0; i <= duration; i++) {
      const accumulating = i > 0 && i <= years;
      if (accumulating) balance = projectMonthlyBalance(balance, payment, monthly, 12);
      else if (i > years) balance = Math.max(0, balance * (1 + annual - draw));
      chartData.push({
        year: year + i, age: incomeGoal ? age + i : undefined, balance, targetBalance: target,
        savingsRate: accumulating ? payment * 12 : 0, totalSaved: Math.min(i, years) * payment * 12,
        projectedIncome: incomeGoal ? retirementIncome(balance, draw, tax) : 0,
      });
    }
    return { chartData, requiredSavings: payment * 12, error: null, targetBalance: target, taxRate: tax };
  } catch { return invalid('Check your balance, target and return rate.'); }
}
