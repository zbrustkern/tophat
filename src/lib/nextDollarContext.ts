import type { useMasterCalculations } from '@/hooks/useMasterCalculations';
import type { GlobalSettings, Plan } from '@/types/chart';
import { contributionContext } from './contributionContext';
import { portfolioModel } from './calculations/portfolio';
import { activeRecords, applies, monthIndex, monthlyDeposit } from './calculations/commitments';
import type { TaxBasis } from './calculations/payrollDelta';

type Household = NonNullable<ReturnType<ReturnType<typeof useMasterCalculations>['calculateMasterData']>>;

// Adapt the same reconciled household used by the dashboard. Never select
// another job, balance, or budget to fill in missing facts.
export function nextDollarContext(data: Household, plans: Plan[], settings: GlobalSettings, asOf: string) {
  const { selected, modeledChecks, manual, waterfall } = data;
  const blockers = [...data.cashIssues];
  if (!data.incomeKnown || (!manual && !selected.income.length)) blockers.push('Select Income or enter observed take-home pay in Budget.');
  if (!selected.budget || !data.transfers.rows.some(r => r.status === 'independent')) {
    blockers.push('Add monthly spending to Budget, including any recurring commitments.');
  }
  if (!Number.isFinite(waterfall.netCashFlow) || !Number.isFinite(waterfall.annualCoreBudget) ||
      waterfall.annualCoreBudget < 0) blockers.push('Review pay and spending amounts in Budget.');
  const jobs = modeledChecks.filter(c => c.row.income > 0).map(({ plan, row }) => ({
    id: plan.id, name: plan.planName, annualPay: row.income, annualScheduled: row.netContribution,
    preTax: plan.details.taxType !== 'postTax',
    rate: plan.details.employerMatchRate, limit: plan.details.employerMatchLimit
  }));
  const complete = modeledChecks.length === selected.income.length;
  const modeled = !manual && complete && modeledChecks.every(c => c.plan.details.useGlobalSettings !== false);
  if (!manual && jobs.length > 1 && !modeled) {
    blockers.push('Enable household tax assumptions on all jobs or enter observed household pay in Budget.');
  }
  const basis: TaxBasis | undefined = modeled ? {
    mode: 'modeled', annualTaxable: waterfall.grossIncome - waterfall.preTaxSavings,
    filingStatus: settings.filingStatus ?? 'Single', state: settings.stateOfResidence ?? 'TX',
    dependents: settings.dependents ?? 0
  } : undefined;
  const accounts = selected.portfolios.map(p => {
    const context = contributionContext(p, plans, settings, asOf);
    const issue = selected.accountIssues[0] || context.warnings[0] || portfolioModel(p.details, asOf).errors[0];
    return { ...context, issue };
  });
  const goals = data.goalResults.map(({ plan: g, ...result }) => {
    const ids = g.details.linkedPortfolioIds ?? [];
    const eligible = selected.funding.filter(f => f.claims.some(c => c.goal.id === g.id && c.share && c.share > 0))
      .map(f => f.account.id);
    const retirement = g.planType === 'savings' && g.details.goalType === 'income_stream';
    const issue = result.error || (result.required === null ? 'The goal is due now. Review its deadline.' :
      ids.length && !eligible.length ? 'Confirm a positive account share for this goal.' : undefined);
    const creditedPayroll = activeRecords(settings).filter(r => r.goalId === g.id && r.channel === 'payroll' &&
      r.kind === 'deposit' && applies(r, monthIndex(asOf))).map(r => ({ id: r.sourceId, amount: monthlyDeposit(r) }));
    return { creditedPayroll, id: g.id, name: g.planName, issue, required: result.required, months: result.months,
      linked: ids.length > 0, eligible, retirement, preTax: g.details.taxType !== 'postTax' };
  });
  return { asOf, blockers, annualSurplus: waterfall.netCashFlow, incomeSource: data.incomeSource,
    manual, complete, basis, jobs, accounts, goals, accountIssues: selected.accountIssues };
}

export type NextDollarFacts = ReturnType<typeof nextDollarContext>;
