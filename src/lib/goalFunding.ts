import type { CollegePlan, GlobalSettings, RebalancePlan, SavingsPlan } from '@/types/chart';
import { savingsAssumptions } from './calculations/retirement';
import { projectCollege, resolveCollegeInputs } from './calculations/college';
import { effectiveMonthlyRate, projectMonthlyBalance, solveMonthlyDeposit } from './math/schedule';
import { accountTimeline, activeRecords, applies, monthIndex, monthlyDeposit } from './calculations/commitments';
import { valuePortfolio } from './portfolioValue';

export type Goal = CollegePlan | SavingsPlan;
export type Split = NonNullable<GlobalSettings['goalShares']>[number];
export type FundingSource = {
  account: RebalancePlan; available: number; claims: { goal: Goal; share: number | undefined }[];
  storedShares: Split[];
  error?: string;
};

// Reserve goals can count the protected cash itself. A stale split never silently grants
// the remaining claimant the former claimant's portion.
export function fundingSources(accounts: RebalancePlan[], goals: Goal[], splits: Split[] = []) {
  const sources: FundingSource[] = [];
  for (const account of accounts) {
    const linked = goals.filter(g => g.details.linkedPortfolioIds?.includes(account.id));
    if (!linked.length) continue;
    const storedShares = splits.filter(row => row.accountId === account.id);
    const saved = storedShares.filter(row => linked.some(goal => goal.id === row.goalId));
    const claims = linked.map(goal => {
      const matching = saved.filter(row => row.goalId === goal.id);
      const share = matching.length === 1 ? matching[0].share :
        !saved.length && linked.length === 1 ? 1 : undefined;
      return { goal, share };
    });
    const { total } = valuePortfolio(account.details);
    const floor = account.details.cashFloor ?? 0;
    const available = account.details.portfolioPurpose === 'Cash Reserve' ? total : Math.max(0, total - floor);
    let error: string | undefined;
    if (!Number.isFinite(total) || total < 0 || !Number.isFinite(floor) || floor < 0) error = 'Review the account balance and cash floor.';
    else if (claims.some(c => c.share === undefined || !Number.isFinite(c.share) || c.share < 0 || c.share > 1)) {
      error = 'Confirm a percentage for each linked goal.';
    } else if (claims.reduce((sum, c) => sum + c.share!, 0) > 1 + 1e-10) error = 'Goal shares exceed 100%.';
    sources.push({ account, claims, storedShares, available, error });
  }
  return sources;
}

// Eligibility is a modeling boundary. Do not assume an exception, tax-free
// access, or a particular withdrawal date for a different account purpose.
function usageIssue(account: RebalancePlan, goal: Goal) {
  const { taxType, portfolioPurpose } = account.details;
  const retirement = goal.planType === 'savings' && goal.details.goalType === 'income_stream';
  if (portfolioPurpose === 'Cash Reserve' && !(goal.planType === 'savings' && goal.details.priority === 'reserve')) {
    return 'This account is reserved for liquidity.';
  }
  if (taxType === '529') return goal.planType === 'college' ? null : 'Only education goals are modeled for this account.';
  if (taxType === 'preTax' || taxType === 'postTax') {
    if (!retirement) return 'Access outside retirement needs a separate withdrawal model.';
    if ((goal.details.taxType ?? 'preTax') !== taxType) return 'Review the retirement goal and account tax assumptions.';
    return null;
  }
  if (taxType !== 'taxable') return 'Choose an account tax type in Portfolio.';
  return null;
}

export function householdGoal(goal: Goal, sources: FundingSource[], settings: GlobalSettings, asOf?: string) {
  const ids = Array.from(new Set(goal.details.linkedPortfolioIds ?? []));
  const invalid = (message: string) => ({ error: message, required: null, opening: null, projected: null, months: null, target: null });
  try {
    let months: number, target: number, depositRate: number, opening: number;
    if (goal.planType === 'college') {
      const { inputs } = resolveCollegeInputs(goal, settings, [], asOf);
      const result = projectCollege(inputs);
      months = Math.round((inputs.collegeAge - inputs.childAge) * 12);
      if (asOf && goal.details.projectionDate) {
        const month = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));
        const elapsed = month(asOf) - month(goal.details.projectionDate);
        if (elapsed < 0) return invalid('Review the future start date for this college goal.');
        months = Math.max(0, months - elapsed);
      }
      target = result.projectedTarget;
      depositRate = inputs.annualReturn;
      opening = inputs.openingBalance;
    } else {
      const inputs = savingsAssumptions(goal, settings);
      if (!Number.isInteger(inputs.years) || inputs.years < 0 || inputs.years > 120 ||
          (inputs.incomeGoal && (inputs.draw <= 0 || inputs.draw > 1 || inputs.tax >= 1))) {
        return invalid('Review the timeline, withdrawal rate and tax assumptions.');
      }
      months = inputs.years * 12;
      depositRate = inputs.annual;
      opening = goal.details.currentBalance;
      target = inputs.target;
    }
    if (!Number.isFinite(target) || target < 0) return invalid('Review the goal amount.');
    let projected = 0;
    const records = asOf ? activeRecords(settings) : [];
    const start = asOf ? monthIndex(asOf) : 0;
    if (ids.length) {
      opening = 0;
      for (const id of ids) {
        const source = sources.find(row => row.account.id === id);
        const claim = source?.claims.find(c => c.goal.id === goal.id);
        if (!source || !claim) return invalid('Account missing or excluded. Review the link.');
        if (source.error || claim.share == null) return invalid(source.error ?? 'Confirm the split.');
        if (!claim.share) continue;
        const issue = usageIssue(source.account, goal);
        if (issue) return invalid(source.account.planName + ' · ' + issue);
        const amount = claim.share * source.available;
        opening += amount;
        projected += records.length ? accountTimeline(source.account, records, start, months, settings.returnRate,
          { share: claim.share, goalId: goal.id, available: source.available }).assigned
          : projectMonthlyBalance(amount, 0, effectiveMonthlyRate(source.account.details.targetAnnualReturn ?? settings.returnRate), months);
      }
    } else projected = projectMonthlyBalance(opening, 0, effectiveMonthlyRate(depositRate), months);
    for (const r of records) {
      if (r.goalId !== goal.id || r.kind !== 'deposit' || r.destinationAccountId) continue;
      const growth = 1 + effectiveMonthlyRate(depositRate);
      for (let i = 0; i < months; i++) {
        if (applies(r, start + i)) projected += monthlyDeposit(r) * growth ** (months - i - 1);
      }
    }
    // Existing assets grow at their own rates. Only hypothetical future
    // deposits grow at the goal's assumption. No new household flow is created.
    const required = solveMonthlyDeposit(0, Math.max(0, target - projected), effectiveMonthlyRate(depositRate), months);
    return { error: null, required, opening, projected, months, target };
  } catch {
    return invalid('Review the balance, rate and timeline.');
  }
}
