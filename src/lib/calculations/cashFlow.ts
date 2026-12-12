import type { BudgetPlan, GlobalSettings, IncomeChartData, IncomePlan } from '@/types/chart';
import { calculateTaxes } from '@/lib/taxes/engine';

export type Paycheck = { plan: IncomePlan; row: IncomeChartData };

export function payroll(checks: Paycheck[], settings: GlobalSettings | null, payor?: string) {
  const selected = (id?: string) => !payor || payor === 'All' || (id ?? 'Joint') === payor;
  let grossIncome = 0, preTaxSavings = 0, postTaxSavings = 0, taxes = 0;
  let modeledTaxable = 0, selectedTaxable = 0;
  for (const { plan, row } of checks) {
    const include = selected(plan.details.payorId);
    const pre = plan.details.taxType !== 'postTax';
    const taxable = row.income - (pre ? row.netContribution : 0);
    const modeled = settings && plan.details.useGlobalSettings !== false;
    if (modeled) modeledTaxable += taxable;
    if (!include) continue;
    grossIncome += row.income;
    if (pre) preTaxSavings += row.netContribution;
    else postTaxSavings += row.netContribution;
    if (modeled) selectedTaxable += taxable;
    else taxes += row.income - row.netContribution - row.takeHome;
  }
  // Allocate the one filing-unit estimate pro rata for payor views.
  if (settings && modeledTaxable > 0) {
    const result = calculateTaxes(modeledTaxable, settings.filingStatus ?? 'Single',
      settings.stateOfResidence ?? 'TX', settings.dependents);
    taxes += result.totalTax * (selectedTaxable / modeledTaxable);
  }
  return { grossIncome, preTaxSavings, postTaxSavings, taxes,
    takeHome: grossIncome - taxes - preTaxSavings - postTaxSavings };
}

export function annualCashFlow(checks: Paycheck[], settings: GlobalSettings | null,
  plan: BudgetPlan | undefined, annualCoreBudget: number, payor?: string) {
  const details = plan?.details;
  const manual = details?.useGlobalSettings === false ? details.monthlyTakeHome : undefined;
  const household = !payor || payor === 'All';
  let pay = payroll(checks, settings, payor);
  if (manual !== undefined) {
    const takeHome = household || payor === 'Joint' ? manual * 12 : 0;
    // Net pay is an observation. Do not infer gross or charge payroll deductions again.
    pay = { grossIncome: 0, taxes: 0, preTaxSavings: 0, postTaxSavings: 0, takeHome };
  } else if (settings && details?.useGlobalSettings !== false && !checks.length) {
    const grossIncome = settings.incomes?.filter(inc => household || inc.payorId === payor)
      .reduce((sum, inc) => sum + inc.amount, 0) ?? 0;
    const taxes = grossIncome * (settings.taxRate ?? 0);
    pay = { ...pay, grossIncome, taxes, takeHome: grossIncome - taxes };
  }
  return { ...pay, annualCoreBudget, netCashFlow: pay.takeHome - annualCoreBudget };
}
