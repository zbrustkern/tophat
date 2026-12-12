import type { GlobalSettings, IncomePlan, Plan, SavingsPlan } from '@/types/chart';
import { selectHousehold } from './householdSelection';
import { incomeYears, projectIncome, projectSavings, retirementIncome } from './calculations/retirement';
import { effectiveMonthlyRate, solveMonthlyDeposit } from './math/schedule';
import { goals, type Priority } from './startingPoint';

type Household = ReturnType<typeof selectHousehold>;

export function includedPlans(selected: Household) {
  return [...selected.incomeSources, ...selected.savings, ...selected.college, ...selected.portfolios,
    selected.budget, selected.house].filter((p): p is NonNullable<typeof p> => !!p);
}

// A standalone plan joins only on a deliberate action. Replacements are described
// to the user before saving. Never revive a scenario by passing an ID here.
export function inclusion(plan: Plan, selected: Household) {
  if (plan.membership === 'variant' || includedPlans(selected).some(p => p.id === plan.id)) return null;
  const add = (plans: Plan[]) => [...plans.map(p => p.id), plan.id];
  const replace = (p?: Plan) => p ? 'Replace ' + p.planName : 'Include';
  switch (plan.planType) {
    case 'income': {
      const replaces = selected.income.some(p => !!p.details.householdEstimate !== !!plan.details.householdEstimate);
      return { label: replaces ? plan.details.householdEstimate ? 'Replace all jobs' : 'Replace household estimate'
        : selected.income.length ? 'Add another job' : 'Use for household income',
        patch: { incomePlanIds: replaces ? [plan.id] : add(selected.income), incomePlanId: '', incomeReplacements: [] } };
    }
    case 'budget': return { label: replace(selected.budget), patch: { budgetPlanId: plan.id } };
    case 'house': return { label: replace(selected.house), patch: { housePlanId: plan.id } };
    case 'savings': return { label: 'Include goal', patch: { savingsPlanIds: add(selected.savings), savingsPlanId: '' } };
    case 'college': return { label: 'Include goal', patch: { collegePlanIds: add(selected.college), collegePlanId: '' } };
    case 'rebalance': return { label: 'Include account', patch: { portfolioPlanIds: add(selected.portfolios), portfolioPlanId: '' } };
    default: return null;
  }
}

// Carry only editable inputs. The saved job gets a fresh ID and starts outside the household.
export function jobDraft(pay: IncomePlan): IncomePlan {
  return {
    id: 'new', planType: 'income', planName: 'Individual job', lastUpdated: new Date(),
    details: { ...pay.details, householdEstimate: false, balance: 0 }
  };
}

export function goalDraft(key: Priority, pay: IncomePlan, settings: GlobalSettings): SavingsPlan {
  const d = pay.details;
  const local = d.useGlobalSettings === false;
  const age = local ? d.currentAge ?? settings.currentAge : settings.currentAge;
  const retirement = key === 'retirement';
  return {
    id: 'new', planType: 'savings', lastUpdated: new Date(), planName: goals.find(g => g.key === key)!.label,
    details: {
      goalType: retirement ? 'income_stream' : 'target_amount', desiredIncome: 0, targetAmount: 0,
      timelineYears: key === 'home' ? 5 : 1, currentBalance: retirement ? d.balance : 0,
      currentAge: age, retirementAge: age + incomeYears(pay, settings),
      taxRate: d.retirementTaxRate ?? 0, returnRate: retirement ? (local ? d.returnRate : settings.returnRate) : 0,
      withdrawalRate: local ? d.withdrawalRate ?? settings.withdrawalRate : settings.withdrawalRate, useGlobalSettings: false, priority: key,
      ...(retirement ? { comparisonIncomeId: pay.id } : {})
    }
  };
}

export function retirementPreview(selected: Household, settings: GlobalSettings, year: number,
  projection?: ReturnType<typeof projectIncome>,
  dated?: { retirementBalance: number; initialPayroll: number }[]) {
  // A selected account replaces the Income opening balance. Its retirement eligibility
  // is unknown, so the dashboard shows the household asset milestone instead.
  if (selected.income.length !== 1 || selected.portfolios.length) return null;
  const pay = selected.income[0];
  const d = pay.details;
  const rows = projection ?? projectIncome(pay, settings, year);
  const original = rows.at(-1);
  if (!original) return null;
  const years = rows.length - 1;
  const local = d.useGlobalSettings === false;
  const point = dated?.[years - 1];
  if (dated && years && (!point || !Number.isFinite(point.retirementBalance))) return null;
  const draw = local ? d.withdrawalRate ?? .04 : settings.withdrawalRate;
  const end = point ? { ...original, balance: point.retirementBalance,
    conservativeIncome: retirementIncome(point.retirementBalance, draw) } : original;
  const first = point && dated ? { ...rows[1], netContribution: dated[0].initialPayroll } : rows[1] ?? rows[0];
  const targets = selected.savings.filter(p => p.details.goalType === 'income_stream');
  const goal = targets.length === 1 ? targets[0] : undefined;
  const standalone = { pay, first, end, gap: null, goal,
    originalIncome: point ? original.conservativeIncome : null };
  if (rows.length === 1 || !goal || goal.details.comparisonIncomeId !== pay.id || goal.details.linkedPortfolioIds?.length) return standalone;
  const goalLocal = goal.details.useGlobalSettings === false;
  const g = goal.details;
  const age = goalLocal ? g.currentAge ?? 30 : settings.currentAge;
  const stop = goalLocal ? g.retirementAge ?? 65 : settings.retirementAge;
  const target = projectSavings(goal, settings, [], year);
  // Only compare matched level schedules. No invented transfer or funding verdict.
  if (target.error || age !== (local ? d.currentAge : settings.currentAge) || stop - age !== rows.length - 1 || d.balance !== g.currentBalance ||
      (local ? d.returnRate : settings.returnRate) !== (goalLocal ? g.returnRate : settings.returnRate) ||
      (local ? d.withdrawalRate ?? .04 : settings.withdrawalRate) !== (goalLocal ? g.withdrawalRate ?? .04 : settings.withdrawalRate) ||
      (d.retirementTaxRate ?? 0) !== target.taxRate || d.disasterConfig?.active ||
      rows.slice(1).some(r => r.netContribution !== end.netContribution || r.employerMatchAmount !== 0)) return standalone;
  // Solve only for the remaining shortfall. A dated election can expire
  // before retirement, so the current contribution cannot be extrapolated.
  const gap = solveMonthlyDeposit(0, Math.max(0, target.targetBalance - end.balance),
    effectiveMonthlyRate(local ? d.returnRate : settings.returnRate), years * 12);
  return { ...standalone, gap };
}
