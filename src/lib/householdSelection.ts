import type { GlobalSettings, Plan, PlanType } from '@/types/chart';

type Selection = NonNullable<GlobalSettings['activePlans']>;

// A new independent plan or a saved experiment must never displace the one legacy
// plan that an existing household was using before explicit selection existed.
export function selectHousehold(plans: Plan[], active: Selection = {}) {
  const issues: string[] = [];
  const eligible = plans.filter(p => p.membership !== 'variant');
  function pick<T extends PlanType>(type: T, ids?: string[], old?: string) {
    const candidates = eligible.filter((p): p is Extract<Plan, { planType: T }> => p.planType === type);
    if (ids !== undefined && old && !ids.includes(old)) {
      issues.push(`Confirm conflicting ${type} selections in Settings.`);
    }
    const requested = ids ?? (old !== undefined ? (old ? [old] : []) : undefined);
    if (requested !== undefined) {
      const selected = candidates.filter(p => requested.includes(p.id));
      if (selected.length !== new Set(requested).size) issues.push(`A selected ${type} plan is unavailable.`);
      return selected;
    }
    const baseline = candidates.filter(p => p.membership === 'baseline');
    if (baseline.length) return baseline;
    const legacy = candidates.filter(p => !p.membership);
    if (legacy.length > 1 && type !== 'rebalance') {
      issues.push(`Choose which ${type} plans to include in Settings.`);
      return [];
    }
    return legacy;
  }
  const chosenIncome = pick('income', active.incomePlanIds, active.incomePlanId);
  const detailedIncome = chosenIncome.filter(plan => !plan.details.householdEstimate);
  const income = detailedIncome.length ? detailedIncome : chosenIncome;
  if (chosenIncome.length > income.length) {
    issues.push('Selected jobs replace the entire household estimate. Verify that every earner is covered.');
  }
  const savings = pick('savings', active.savingsPlanIds, active.savingsPlanId);
  const college = pick('college', active.collegePlanIds, active.collegePlanId);
  const portfolios = pick('rebalance', active.portfolioPlanIds, active.portfolioPlanId);
  const budget = pick('budget', undefined, active.budgetPlanId)[0];
  const house = pick('house', undefined, active.housePlanId)[0];
  const links = [...savings, ...college].flatMap(p => p.details.linkedPortfolioIds ?? []);
  if (links.some(id => !portfolios.some(p => p.id === id))) issues.push('A goal references a missing or excluded account.');
  if (new Set(links).size !== links.length) issues.push('Multiple goals share an account. Confirm the split before relying on goal progress.');
  return { income, savings, college, portfolios, budget, house, issues };
}
