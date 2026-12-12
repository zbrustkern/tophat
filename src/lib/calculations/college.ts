import type { CollegeChartData, CollegeDetails, CollegePlan, GlobalSettings, Plan, RebalancePlan } from '@/types/chart';
import { portfolioTotal } from '@/lib/portfolioValue';
import { effectiveMonthlyRate, projectMonthlyBalance, solveMonthlyDeposit } from '@/lib/math/schedule';

export interface CollegeInputs {
  asOfDate: string;
  calculationMode: CollegeDetails['calculationMode'];
  childAge: number;
  collegeAge: number;
  openingBalance: number;
  annualReturn: number;
  plannedMonthlyContribution: number;
  targetAmount: number;
  targetDollarBasis: 'today' | 'enrollment';
  tuitionInflation: number;
}

export function todayDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Translate old horizon-based demo records at read time. */
export function normalizeCollegeDetails(details: CollegeDetails): CollegeDetails {
  const legacy = details as CollegeDetails & { yearsUntilCollege?: number; annualReturn?: number };
  const collegeAge = details.collegeAge ?? (legacy.yearsUntilCollege !== undefined ? 18 : undefined);
  return {
    ...details,
    calculationMode: details.calculationMode ?? 'goal',
    collegeAge,
    childAge: details.childAge ?? (collegeAge - (legacy.yearsUntilCollege ?? NaN)),
    returnRate: details.returnRate ?? legacy.annualReturn ?? NaN
  };
}

export function resolveCollegeInputs(plan: CollegePlan, settings?: GlobalSettings | null, allPlans: Plan[] = [], asOfDate = todayDate()) {
  const d = normalizeCollegeDetails(plan.details);
  const ids = Array.from(new Set(d.linkedPortfolioIds ?? []));
  const linked = allPlans.filter((p): p is RebalancePlan => p.planType === 'rebalance' && p.membership !== 'variant' && ids.includes(p.id));
  const warnings: string[] = [];
  const linksAvailable = ids.length > 0 && linked.length === ids.length;
  const linkedTotal = linked.reduce((sum, p) => sum + portfolioTotal(p.details), 0);
  if (ids.length && !linksAvailable) warnings.push('A linked portfolio is unavailable. The calculation uses the manual opening balance.');
  if (d.targetDollarBasis === undefined) warnings.push('This legacy target uses today’s dollars and the original 5% annual tuition inflation assumption.');
  if (d.useGlobalSettings !== false && !settings) warnings.push('The calculation uses the return stored in this plan while household settings are unavailable.');
  const inputs: CollegeInputs = {
    asOfDate: d.projectionDate ?? asOfDate,
    calculationMode: d.calculationMode,
    childAge: d.childAge, collegeAge: d.collegeAge,
    openingBalance: linksAvailable ? linkedTotal : d.currentBalance,
    annualReturn: d.useGlobalSettings !== false && settings ? settings.returnRate : d.returnRate,
    plannedMonthlyContribution: d.monthlyContribution ?? 0,
    targetAmount: d.targetAmount, targetDollarBasis: d.targetDollarBasis ?? 'today',
    tuitionInflation: d.tuitionInflationRate ?? 0.05
  };
  return { inputs, warnings, linksAvailable };
}

function projectionMonths(inputs: CollegeInputs) {
  const { childAge, collegeAge, asOfDate } = inputs;
  const date = new Date(asOfDate + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate) || isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== asOfDate) {
    throw new RangeError('Enter a valid projection date.');
  }
  if (![childAge, collegeAge].every(Number.isFinite) || childAge < 0 || collegeAge < childAge || collegeAge > 120) {
    throw new RangeError('Enrollment age must be at least the current age, with both ages between 0 and 120.');
  }
  const months = (collegeAge - childAge) * 12;
  if (Math.abs(months - Math.round(months)) > 0.000001) throw new RangeError('Enter ages that give a whole number of months until enrollment.');
  if (!['today', 'enrollment'].includes(inputs.targetDollarBasis) || !['goal', 'contribution'].includes(inputs.calculationMode)) {
    throw new RangeError('Select a calculation mode and target dollar basis.');
  }
  if (![inputs.targetAmount, inputs.openingBalance, inputs.plannedMonthlyContribution].every(v => Number.isFinite(v) && v >= 0)) {
    throw new RangeError('Enter a nonnegative target, opening balance and monthly deposit.');
  }
  if (inputs.targetDollarBasis === 'today' && (!Number.isFinite(inputs.tuitionInflation) || inputs.tuitionInflation <= -1)) {
    throw new RangeError('Annual tuition inflation must exceed −100%.');
  }
  return Math.round(months);
}

export function projectCollege(inputs: CollegeInputs) {
  const months = projectionMonths(inputs);
  const monthlyRate = effectiveMonthlyRate(inputs.annualReturn);
  const projectedTarget = inputs.targetDollarBasis === 'today'
    ? inputs.targetAmount * Math.pow(1 + inputs.tuitionInflation, months / 12) : inputs.targetAmount;
  const requiredMonthlyContribution = solveMonthlyDeposit(inputs.openingBalance, projectedTarget, monthlyRate, months);
  const deposit = inputs.calculationMode === 'contribution' ? requiredMonthlyContribution ?? 0 : inputs.plannedMonthlyContribution;
  const plannedBalance = projectMonthlyBalance(inputs.openingBalance, inputs.plannedMonthlyContribution, monthlyRate, months);
  const asOf = new Date(inputs.asOfDate + 'T00:00:00Z');
  function point(month: number): CollegeChartData {
    const date = new Date(asOf);
    // Accrual and deposits are monthly. Every future point is dated at month-end.
    if (month > 0) date.setUTCMonth(asOf.getUTCMonth() + month + 1, 0);
    return {
      date: date.toISOString().slice(0, 10), age: inputs.childAge + month / 12,
      balance: projectMonthlyBalance(inputs.openingBalance, deposit, monthlyRate, month),
      totalContributions: inputs.openingBalance + deposit * month, projectedCost: projectedTarget
    };
  }
  const chartData: CollegeChartData[] = [];
  for (let month = 0; month < months; month += 12) chartData.push(point(month));
  const enrollment = point(months);
  chartData.push(enrollment);
  return {
    chartData, enrollmentBalance: enrollment.balance, projectedTarget,
    calculatedMonthlyContribution: deposit, finalTargetAmount: enrollment.balance,
    requiredMonthlyContribution, plannedMonthlyContribution: inputs.plannedMonthlyContribution,
    monthlyGap: requiredMonthlyContribution === null ? null : Math.max(0, requiredMonthlyContribution - inputs.plannedMonthlyContribution),
    shortfall: Math.max(0, projectedTarget - plannedBalance)
  };
}

/** Preserve the household's year-end series and four tuition withdrawals separately from the editor. */
function householdProjection(inputs: CollegeInputs, result: ReturnType<typeof projectCollege>) {
  const series: CollegeChartData[] = [];
  const enrollment = result.chartData[result.chartData.length - 1];
  const monthsToEnrollment = Math.round((inputs.collegeAge - inputs.childAge) * 12);
  const monthlyRate = effectiveMonthlyRate(inputs.annualReturn);
  let balance = enrollment.balance;
  let previousMonth = monthsToEnrollment;
  for (let month = 0; month <= 480; month += 12) {
    if (month <= monthsToEnrollment) {
      series.push(result.chartData[month / 12]);
    } else {
      balance = projectMonthlyBalance(balance, 0, monthlyRate, month - previousMonth);
      // Four annual withdrawals, on the first household anniversary following each school year.
      if (month <= monthsToEnrollment + 48) balance = Math.max(0, balance - result.projectedTarget / 4);
      series.push({ ...enrollment, date: undefined, age: inputs.childAge + month / 12, balance });
      previousMonth = month;
    }
  }
  return series;
}

export function calculateCollegeData(plan: CollegePlan, settings?: GlobalSettings | null, plans?: Plan[], asOfDate?: string) {
  const { inputs, warnings } = resolveCollegeInputs(plan, settings, plans, asOfDate);
  try {
    const result = projectCollege(inputs);
    let householdChartData: CollegeChartData[] = [];
    try {
      householdChartData = householdProjection(inputs, result);
    } catch {
      warnings.push('The longer household projection exceeds the supported range.');
    }
    return { ...result, householdChartData, warnings, error: null as string | null };
  } catch (error) {
    return {
      chartData: [] as CollegeChartData[], householdChartData: [] as CollegeChartData[],
      calculatedMonthlyContribution: 0, finalTargetAmount: 0, enrollmentBalance: 0, projectedTarget: 0,
      plannedMonthlyContribution: 0, requiredMonthlyContribution: null, monthlyGap: null, shortfall: 0,
      warnings, error: error instanceof Error ? error.message : 'Review the college inputs.'
    };
  }
}
