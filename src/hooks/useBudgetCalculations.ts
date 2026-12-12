import type { BudgetPlan, BudgetLineItem, GlobalSettings, Plan } from '@/types/chart';
import { selectHousehold } from '@/lib/householdSelection';
import { activeRecords, commitmentMonth, monthIndex } from '@/lib/calculations/commitments';
import { todayDate } from '@/lib/calculations/college';
import { annualCashFlow } from '@/lib/calculations/cashFlow';
import { incomeYears, projectIncome } from '@/lib/calculations/retirement';
import { resolveBudgetTransfers } from '@/lib/calculations/budgetTransfers';
import { calculateAnnualPropertyTax, monthlyPayment } from './useHouseCalculations';

function calculateBudgetData(plan: BudgetPlan, settings: GlobalSettings | null, plans: Plan[], view = 'All', asOf = todayDate()) {
  const { lineItems = [] } = plan.details;
  const selected = selectHousehold(plans, settings?.activePlans, settings?.goalShares);
  const payors = Array.from(new Set([
    ...(settings?.payors ?? []), ...lineItems.map(item => item.payorId),
    ...selected.income.map(p => p.details.payorId), ...(settings?.incomes ?? []).map(i => i.payorId)
  ].filter((name): name is string => !!name && !['Joint', 'All'].includes(name))));
  function share(payor = 'Joint') {
    if (view === 'All' || (payor || 'Joint') === view) return 1;
    if ((!payor || payor === 'Joint') && payors.includes(view)) return 1 / payors.length;
    return 0;
  }
  const issues = [...selected.issues];
  const cashIssues = [...selected.cashIssues];
  const flag = (message: string) => { issues.push(message); cashIssues.push(message); };
  const localMode = plan.details.useGlobalSettings === false;
  const legacyLinked = localMode && plan.id !== 'new' && !plan.membership &&
    !Object.hasOwn(plan.details, 'monthlyTakeHome') && selected.income.length > 0;
  const manual = localMode && !legacyLinked;
  // Model sources for attribution even when cash starts with observed net pay.
  const modeledChecks = selected.income.flatMap(plan => {
    const years = incomeYears(plan, settings);
    if (!Number.isInteger(years) || years < 0 || years > 120) return [];
    const first = Math.min(years, 1);
    const row = projectIncome(plan, settings, new Date().getFullYear(), first)[first];
    return row ? [{ plan, row }] : [];
  });
  const checks = manual ? [] : modeledChecks;
  const transfers = resolveBudgetTransfers(lineItems, selected.income, modeledChecks);
  issues.push(...transfers.issues);
  if (!transfers.resolved) cashIssues.push(...transfers.issues);
  let bills = 0, itemizedHouseholdExpenses = 0, eligibleFloatMonthlySpend = 0;
  const spendingEstimate = lineItems.find(item => item.id === 'monthly-estimate');
  const names = new Set<string>();
  const possibleDuplicates = new Set<string>();
  for (const resolution of transfers.rows) {
    const { item } = resolution;
    const amount = item.monthlyAmount;
    const label = (item.bill ?? '').trim().toLowerCase();
    if (!Number.isFinite(amount) || amount < 0) {
      flag(`Review the monthly amount for ${item.bill || 'an unnamed bill'}.`);
      continue;
    }
    if (item === spendingEstimate) continue;
    if (resolution.status === 'attribution') continue;
    bills += amount * share(item.payorId);
    itemizedHouseholdExpenses += amount;
    const key = JSON.stringify([label, (item.company ?? '').trim().toLowerCase(), item.payorId || 'Joint', amount]);
    if (label && amount > 0 && names.has(key)) possibleDuplicates.add(item.bill.trim());
    names.add(key);
    if (!item.payrollTransferId && !/hous|mortgage|rent\b/i.test((item.category ?? '') + ' ' + label)) eligibleFloatMonthlySpend += amount * share(item.payorId);
  }
  for (const label of Array.from(possibleDuplicates)) flag(`Possible duplicate bill “${label}”. Both entries count toward monthly bills.`);

  const house = selected.house;
  const manualHousing = transfers.rows.some(({ item, status }) => status !== 'attribution' && item.monthlyAmount > 0 &&
    (/\bmortgage\b|\brent\b|\bhousing\b|property tax|home insurance/i.test(item.bill) || /^(house|housing)$/i.test(item.category)));
  const includeHousing = plan.details.includeHousing ?? !manualHousing;
  if (house && manualHousing) {
    if (includeHousing) flag('Both your housing row and linked home are included. Check for duplicate payments.');
    else issues.push('Using your housing row. Linked home costs are excluded.');
  }
  const injectedLineItems: BudgetLineItem[] = [];
  let householdHousing = 0;
  if (includeHousing && house?.details.status === 'owned') {
    const d = house.details;
    const mortgage = monthlyPayment(d.currentLoanBalance ?? 0, d.interestRate ?? .05, d.remainingTermMonths ?? 360);
    const costs = calculateAnnualPropertyTax(d) + (d.annualHomeInsurance ?? 0) + (d.annualMaintenance ?? 0);
    householdHousing = mortgage + costs / 12;
    const monthlyAmount = householdHousing * share('Joint');
    bills += monthlyAmount;
    injectedLineItems.push({ id: 'auto-house-' + house.id, bill: 'Housing costs', company: house.planName,
      category: 'Housing', monthlyAmount, payorId: 'Joint' });
  }
  // The dashboard estimate covers all spending. Bills replace its unitemized portion.
  const estimateRemainder = spendingEstimate && Number.isFinite(spendingEstimate.monthlyAmount)
    ? Math.max(0, spendingEstimate.monthlyAmount - itemizedHouseholdExpenses - householdHousing) : 0;
  bills += estimateRemainder * share(spendingEstimate?.payorId);
  if (!manual && checks.length < selected.income.length) issues.push('Check the inputs for an incomplete Income plan.');
  if (manual && selected.income.length) issues.push('This budget uses observed take-home pay. Update the amount when your paycheck changes.');
  if (checks.length && settings?.incomes?.some(i => i.amount && !checks.some(c => c.plan.details.payorId === i.payorId))) {
    issues.push('Only selected jobs count. Check whether these cover all baseline earners.');
  }
  const payrollOverlap = lineItems.find(item => !item.payrollTransferId &&
    /401\s?\(?k\)?|payroll|retirement|saving/i.test(item.bill + ' ' + item.category) &&
    modeledChecks.some(({ plan, row }) => row.netContribution > 0 &&
      (!item.payorId || item.payorId === 'Joint' || !plan.details.payorId || plan.details.payorId === item.payorId) &&
      Math.abs(item.monthlyAmount - row.netContribution / 12) < .005));
  if (payrollOverlap) flag(`“${payrollOverlap.bill}” matches a modeled payroll contribution. If it is already withheld from pay, choose its payroll reference. Otherwise keep it as a separate bill.`);
  if (checks.length > 1 && checks.some(c => c.plan.details.useGlobalSettings === false)) {
    issues.push('Some jobs use individual tax estimates. Enable household assumptions on all jobs for a joint estimate.');
  }
  const manualAmount = plan.details.monthlyTakeHome;
  const hasManual = typeof manualAmount === 'number' && Number.isFinite(manualAmount) && manualAmount >= 0;
  const expectsJobs = !!selected.income.length || !!settings?.activePlans?.incomePlanId ||
    !!settings?.activePlans?.incomePlanIds?.length || selected.issues.some(i => /income selections|income plans/i.test(i));
  // An unavailable chosen job cannot silently authorize a different salary from Settings.
  const payrollSettings = expectsJobs && !checks.length ? null : settings;
  const hasBaseline = !!payrollSettings?.incomes?.some(i => i.amount > 0);
  const incomeSource = legacyLinked ? 'Legacy linked income · enter take-home pay to use a manual amount' : manual ? 'Entered household take-home pay' : checks.length
    ? 'Selected jobs · ' + checks.map(c => c.plan.planName).join(', ') : hasBaseline ? 'Income list in Settings' : 'Income unavailable';
  const incomeKnown = manual ? hasManual && (view === 'All' || view === 'Joint') :
    checks.length ? checks.length === selected.income.length : hasBaseline;
  if (manual && !hasManual) issues.push('Enter monthly take-home pay to see what remains after bills.');
  if (manual && view !== 'All' && view !== 'Joint') issues.push('Take-home pay is recorded for the household. Only bill shares are available for this person.');
  const records = settings && plan.id === selected.budget?.id ? activeRecords(settings) : [];
  const m = commitmentMonth(modeledChecks, records, monthIndex(asOf), manual ? manualAmount : undefined);
  m.issues.forEach(flag);
  issues.push(...m.warnings);
  const bank = m.bank * share('Joint');
  const bridge = view === 'All' || view === 'Joint' ? m.bridge : 0;
  const flow = annualCashFlow(manual ? [] : m.updated, payrollSettings, plan, (bills + bank) * 12, view);
  const waterfall = { ...flow, takeHome: flow.takeHome - bridge * 12, netCashFlow: flow.netCashFlow - bridge * 12 };
  const hysaApy = 0.05;
  const attributedPayrollMonthly = transfers.attributed.reduce((sum, transfer) => sum +
    (transfer.monthlyAmount ?? 0) * (view === 'All' || view === transfer.payorId ? 1 : 0), 0);
  return {
    cashIssues, baseBills: bills, bank, bridge, modeledChecks: m.updated, waterfall, incomeSource, incomeKnown, manual, includeHousing, hasHome: !!house, issues, payors: [...payors, 'Joint'],
    totalExpenses: bills + bank, injectedLineItems, estimateRemainder, transfers, attributedPayrollMonthly,
    floatMetrics: { eligibleFloatMonthlySpend, retainedFloatBuffer: eligibleFloatMonthlySpend, hysaApy, annualFloatYield: eligibleFloatMonthlySpend * hysaApy }
  };
}

export function useBudgetCalculations() {
  return { calculateBudgetData };
}
