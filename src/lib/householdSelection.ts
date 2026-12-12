import type { GlobalSettings, Plan, PlanType } from '@/types/chart';
import { fundingSources } from './goalFunding';
import { reconcileIncome } from './incomeReconciliation';

type Selection = NonNullable<GlobalSettings['activePlans']>;

// A new independent plan or a saved experiment must never displace the one legacy
// plan that an existing household was using before explicit selection existed.
export function selectHousehold(plans: Plan[], active: Selection = {}, shares: GlobalSettings['goalShares'] = []) {
  const issues: string[] = [];
  const cashIssues: string[] = [];
  const accountIssues: string[] = [];
  const eligible = plans.filter(p => p.membership !== 'variant');
  function pick<T extends PlanType>(type: T, ids?: string[], old?: string) {
    const issue = (message: string) => {
      issues.push(message);
      if (type === 'income' || type === 'budget' || type === 'house') cashIssues.push(message);
      else accountIssues.push(message);
    };
    const candidates = eligible.filter((p): p is Extract<Plan, { planType: T }> => p.planType === type);
    if (ids !== undefined && old && !ids.includes(old)) {
      issue(`Confirm conflicting ${type} selections in Settings.`);
    }
    const requested = ids ?? (old !== undefined ? (old ? [old] : []) : undefined);
    if (requested !== undefined) {
      const selected = candidates.filter(p => requested.includes(p.id));
      if (selected.length !== new Set(requested).size) issue(`A selected ${type} plan is unavailable.`);
      return selected;
    }
    const baseline = candidates.filter(p => p.membership === 'baseline');
    if (baseline.length) return baseline;
    const legacy = candidates.filter(p => !p.membership);
    if (legacy.length > 1 && type !== 'rebalance') {
      issue(`Choose which ${type} plans to include in Settings.`);
      return [];
    }
    return legacy;
  }
  const chosenIncome = pick('income', active.incomePlanIds, active.incomePlanId);
  const { income, issues: incomeIssues, provenance: incomeProvenance } = reconcileIncome(chosenIncome, active.incomeReplacements);
  const incomeSources = active.incomeReplacements === undefined ? income : chosenIncome;
  issues.push(...incomeIssues);
  cashIssues.push(...incomeIssues);
  const savings = pick('savings', active.savingsPlanIds, active.savingsPlanId);
  const college = pick('college', active.collegePlanIds, active.collegePlanId);
  const portfolios = pick('rebalance', active.portfolioPlanIds, active.portfolioPlanId);
  const budget = pick('budget', undefined, active.budgetPlanId)[0];
  const house = pick('house', undefined, active.housePlanId)[0];
  const links = [...savings, ...college].flatMap(p => p.details.linkedPortfolioIds ?? []);
  if (links.some(id => !portfolios.some(p => p.id === id))) issues.push('A goal references a missing or excluded account.');
  const funding = fundingSources(portfolios, [...savings, ...college], shares);
  for (const f of funding) {
    if (f.error) issues.push(f.account.planName + ' · ' +
      (f.claims.length > 1 ? 'Multiple goals share an account. ' : '') + f.error);
  }
  return { cashIssues, accountIssues, funding, income, incomeSources, incomeProvenance, savings, college, portfolios, budget, house, issues };
}
