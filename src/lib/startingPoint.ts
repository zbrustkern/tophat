import type { BudgetPlan, GlobalSettings, IncomePlan, Plan, SavingsPlan } from '@/types/chart';
import { projectIncome, projectSavings } from './calculations/retirement';

export const goals = [
  { key: 'retirement', label: 'Retirement income', unit: 'per month' },
  { key: 'reserve', label: 'Emergency fund', unit: 'in 1 year' },
  { key: 'home', label: 'Home deposit', unit: 'in 5 years' },
] as const;
export type Priority = typeof goals[number]['key'];
export type StartingPoint = {
  income: string;
  frequency: 'annual' | 'monthly';
  saving: string;
  spending: string;
  age: string;
  retireAt: string;
  growth: string;
  taxes: string;
  draw: string;
  balance: string;
  targets: Partial<Record<Priority, string>>;
};

export function startingDefaults(settings: GlobalSettings): StartingPoint {
  const percent = (value: number) => String(Number((100 * value).toFixed(4)));
  return {
    income: '', frequency: 'annual', saving: '10', spending: '', balance: '0',
    age: String(settings.currentAge ?? 35), retireAt: String(settings.retirementAge ?? 65),
    growth: percent(settings.returnRate ?? .07), taxes: percent(settings.taxRate ?? .24),
    draw: percent(settings.withdrawalRate ?? .04), targets: {}
  };
}

export function selectionsCleared(active: GlobalSettings['activePlans']) {
  return Object.values(active ?? {}).every(value => value === undefined || value === '' ||
    (Array.isArray(value) && value.length === 0));
}

export function canStart(plans: Plan[], settings: Partial<Pick<GlobalSettings, 'incomes' | 'activePlans'>>) {
  return !plans.length && !settings.incomes?.some(i => i.amount > 0) && selectionsCleared(settings.activePlans);
}

/** Only opt freshly created baselines into categories where an explicit empty selection suppresses them. */
export function starterSelectionPatch(active: GlobalSettings['activePlans'], plans: Plan[]) {
  const patch: NonNullable<GlobalSettings['activePlans']> = {};
  if (!active) return patch;
  const income = plans.filter(p => p.planType === 'income').map(p => p.id);
  const savings = plans.filter(p => p.planType === 'savings').map(p => p.id);
  const budget = plans.find(p => p.planType === 'budget');
  if (income.length && (active.incomePlanIds !== undefined || active.incomePlanId === '')) patch.incomePlanIds = income;
  if (savings.length && (active.savingsPlanIds !== undefined || active.savingsPlanId === '')) patch.savingsPlanIds = savings;
  if (budget && active.budgetPlanId === '') patch.budgetPlanId = budget.id;
  return patch;
}

function amount(value: string, name: string, min = 0, max = 1e12) {
  const number = Number(value);
  if (typeof value !== 'string' || !value.trim() || !Number.isFinite(number) || number < min || number > max) {
    throw new Error('Check ' + name + '.');
  }
  return number;
}

// These are ordinary editor documents. The dashboard never adds the original
// answers to them or persists a parallel copy of the salary or balance.
export function buildStartingPlans(input: StartingPoint, lastUpdated: Date) {
  const income = amount(input.income, 'your gross pay') * (input.frequency === 'monthly' ? 12 : 1);
  const currentAge = amount(input.age, 'your current age', 0, 119);
  const retirementAge = amount(input.retireAt, 'your retirement age', 1, 120);
  if (!Number.isInteger(currentAge) || !Number.isInteger(retirementAge) || retirementAge <= currentAge) {
    throw new Error('Use whole ages and choose a retirement age later than your current age.');
  }
  const saveRate = amount(input.saving, 'your savings rate (0–100%)', 0, 100) / 100;
  const returnRate = amount(input.growth, 'your annual return (above −100%)', -99.99, 100) / 100;
  const withdrawalRate = amount(input.draw, 'your withdrawal rate (above 0% and up to 100%)', .01, 100) / 100;
  const balance = amount(input.balance, 'your opening balance');
  const taxRate = amount(input.taxes, 'your estimated payroll tax rate (0–100%)', 0, 100) / 100;
  const base = { membership: 'baseline' as const, lastUpdated };
  const priorities = goals.filter(g => input.targets[g.key] !== undefined).map(g => g.key);
  const pay: IncomePlan = {
    ...base, id: 'starter-income', planName: 'Household income estimate', planType: 'income',
    details: {
      income, currentAge, timelineYears: retirementAge - currentAge, saveRate, balance, returnRate,
      withdrawalRate, taxRate, raiseRate: 0, autoEscalateSavings: false, useGlobalSettings: false,
      payorId: 'Joint', taxType: 'preTax', priorities, householdEstimate: true
    }
  };
  const plans: Plan[] = [pay];
  if (input.spending !== '') {
    const budget: BudgetPlan = {
      ...base, id: 'starter-budget', planName: 'Monthly spending', planType: 'budget',
      details: { useGlobalSettings: true, includeHousing: false, lineItems: [
        { id: 'monthly-estimate', bill: 'Total spending estimate', monthlyAmount: amount(input.spending, 'monthly spending'),
          company: '', category: 'Other', payorId: 'Joint' }
      ] }
    };
    plans.push(budget);
  }
  for (const { key, label } of goals) {
    const text = input.targets[key];
    if (!text) continue;
    const target = amount(text, label.toLowerCase(), .01);
    const goal: SavingsPlan = {
      ...base, id: 'starter-' + key, planName: label, planType: 'savings',
      details: {
        ...key === 'retirement'
          ? { goalType: 'income_stream', desiredIncome: target * 12, comparisonIncomeId: pay.id, currentAge, retirementAge,
              returnRate, withdrawalRate, currentBalance: balance }
          : { goalType: 'target_amount', targetAmount: target, timelineYears: key === 'home' ? 5 : 1,
              currentBalance: 0, returnRate: 0 },
        useGlobalSettings: false, taxRate: 0, taxType: 'preTax', priority: key
      }
    };
    plans.push(goal);
  }
  return { pay, plans };
}

export function previewStart(input: StartingPoint, now: Date) {
  const { pay, plans } = buildStartingPlans(input, now);
  const rows = projectIncome(pay, null, now.getFullYear()).slice(1);
  const extra = Math.min(1, pay.details.saveRate + .02);
  const alternate = projectIncome({ ...pay, details: { ...pay.details, saveRate: extra } }, null, now.getFullYear()).slice(1);
  const last = rows.at(-1);
  const end = alternate.at(-1);
  if (!last || !end || !Number.isFinite(last.conservativeIncome)) throw new Error('Check your assumptions.');
  const needs = plans.flatMap(plan => {
    if (plan.planType !== 'savings') return [];
    const result = projectSavings(plan, null, plans, now.getFullYear());
    if (result.error) throw new Error(result.error);
    return [{ name: plan.planName, required: result.requiredSavings / 12, retirement: plan.details.goalType === 'income_stream' }];
  });
  return { pay, plans, rows, alternate, last, end, extra, needs };
}

export const guestKey = 'tophat:guest-start:v1';
export function readGuestStart() {
  try {
    const stored = sessionStorage.getItem(guestKey);
    if (!stored) return null;
    const { input, date } = JSON.parse(stored) as { input: StartingPoint; date: string };
    const saved = new Date(date);
    if (Number.isNaN(saved.valueOf())) return null;
    return { input, plans: buildStartingPlans(input, saved).plans };
  } catch { return null; }
}
