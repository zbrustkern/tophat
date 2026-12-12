import type { NextDollarFacts } from '../nextDollarContext';
import { projectContribution, type Account } from './contribution';
import { fitPayroll } from './payrollDelta';

export type Priority = {
  proposalId?: string;
  channel?: 'bank' | 'payroll';
  kind: 'goal' | 'debt' | 'liquidity' | 'account' | 'payroll';
  goalId?: string;
  accountId?: string;
  jobId?: string;
  eligible?: boolean;
  funded?: number; // Existing monthly funding apart from the assigned payroll stream
  amount?: number; // Requested monthly amount for non-goal uses
  balance?: number; // Debt outstanding
  room?: number; // Non-payroll restricted account, annual room after existing commitments
  employeeCeiling?: number; // Source-specific ceiling before payroll when multiple jobs are selected
  matchOnly?: boolean;
};
export type Preview = {
  confirmed: boolean;
  priorities: Priority[];
  marginalRate?: number;
  payrollCeiling?: number; // One shared annual employee ceiling, before selected payroll
};
export type Proposal = {
  gross: number; cost: number; tax: number; match: number;
  gap: number; unmet: number; annualRoom?: number;
  allocation?: ReturnType<typeof projectContribution>;
};
type Outcome = { issue: string } | { proposal: Proposal };
const floor = (value: number) => Math.floor(value + 1e-7);
const cents = (value: number | undefined, name: string) => {
  if (value === undefined || value < 0 || !Number.isSafeInteger(Math.round(value * 100)) ||
      Math.abs(value - Math.round(value * 100) / 100) > 1e-8) throw new Error('Enter ' + name + ' in dollars and cents.');
  return Math.round(value * 100);
};

// One month of a repeated plan. Keep the entire waterfall in cents. A blocked
// destination consumes neither capacity nor the tax benefit of later rows.
export function nextDollar(facts: NextDollarFacts, preview: Preview, reviewLimit?: number) {
  const monthly = floor(facts.annualSurplus * 100 / 12);
  const blockers = [...facts.blockers];
  if (!Number.isSafeInteger(monthly)) blockers.push('Check the annual surplus.');
  else if (monthly <= 0) blockers.push('There is no positive monthly surplus after bills.');
  const capacity = blockers.length ? null : monthly / 100;
  const ready = !blockers.length && preview.confirmed;
  let remaining = ready ? monthly : 0;
  let priorPreTax = 0, priorPayroll = 0;
  const goals = new Set<string>(), accounts = new Set<string>(), jobs = new Set<string>();
  const simulated = new Map<string, Account>();
  const scheduled = facts.jobs.reduce((sum, job) => sum + job.annualScheduled, 0);

  function evaluate(p: Priority): Outcome {
    const goal = facts.goals.find(g => g.id === p.goalId);
    const account = facts.accounts.find(a => a.account.id === p.accountId);
    const job = facts.jobs.find(j => j.id === p.jobId);
    if (p.kind === 'goal' && !goal) return { issue: 'Choose a selected goal.' };
    if (goal?.issue) return { issue: goal.issue };
    if (goal && goals.has(goal.id)) return { issue: 'This goal already has a priority.' };
    if ((p.kind !== 'goal' && p.goalId) || ((p.kind === 'debt' || p.kind === 'liquidity') && (p.jobId || p.accountId)))
      return { issue: 'Review the priority type.' };
    if ((p.kind === 'account' || p.accountId || goal?.linked) && !account)
      return { issue: 'Choose an included account with a confirmed goal share.' };
    if (account) {
      if (account.issue) return { issue: account.issue };
      if (accounts.has(account.account.id)) return { issue: 'Preview one deposit per account to avoid counting gaps twice.' };
      if (goal && !goal.eligible.includes(account.account.id)) return { issue: 'Confirm this account’s share of the goal.' };
      if (!account.account.wrapper || account.account.wrapper === 'crypto') return { issue: 'Choose a supported tax type in Portfolio.' };
    }
    const wrapper = account?.account.wrapper;
    const retirementAccount = wrapper === 'preTax' || wrapper === 'postTax';
    const payroll = p.channel === 'payroll' || p.kind === 'payroll';
    if (p.channel === 'bank' && (p.jobId || payroll)) return { issue: 'Choose one funding channel.' };
    if ((p.kind === 'payroll' || payroll || p.jobId) && !job) return { issue: 'Choose a selected payroll source.' };
    if (job) {
      if (!facts.complete) return { issue: 'Review incomplete Income plans before estimating payroll room.' };
      if (jobs.has(job.id)) return { issue: 'This paycheck is already assigned to another priority.' };
      if ((account && (!retirementAccount || (wrapper === 'preTax') !== job.preTax)) ||
          (goal && (!goal.retirement || goal.preTax !== job.preTax))) return { issue: 'Match the payroll tax type to the retirement destination.' };
    }
    if (!p.eligible) return { issue: 'Confirm eligibility and existing funding for this destination.' };
    let gap: number;
    if (goal) {
      if (goal.required === null || !Number.isFinite(goal.required) || goal.required < 0)
        return { issue: 'Review the goal deadline and monthly requirement.' };
      gap = Math.round(goal.required * 100) - cents(p.funded, 'existing monthly funding, including zero');
    } else {
      gap = cents(p.amount, 'the desired monthly amount');
      if (p.kind === 'debt') gap = Math.min(gap, cents(p.balance, 'the remaining debt balance'));
    }
    let grossLimit = gap;
    let annualRoom: number | undefined;
    let matchAt = (_gross: number) => 0;
    if (job) {
      const rate = job.rate ?? 0, limit = job.limit ?? 0;
      if (![limit, rate, scheduled, job.annualPay, job.annualScheduled].every(n => Number.isFinite(n) && n >= 0) ||
          limit > 1 || (rate > 0 && !limit) || (limit > 0 && !rate)) return { issue: 'Review match terms and scheduled payroll in Income.' };
      const scheduledMonthly = job.annualScheduled * 100 / 12;
      const matchMax = job.annualPay * limit * 100 / 12;
      const existingMatch = Math.min(scheduledMonthly, matchMax) * rate;
      const matchRoom = Math.max(0, matchMax - scheduledMonthly);
      matchAt = gross => Math.round(Math.min(gross, matchRoom) * rate);
      if (goal) {
        const credited = goal.creditedPayroll.filter(r => r.id === job.id).reduce((sum, r) => sum + r.amount, 0);
        gap -= Math.max(0, Math.round(scheduledMonthly + existingMatch - credited * 100));
      }
      annualRoom = cents(preview.payrollCeiling, 'the confirmed annual payroll ceiling') -
        Math.ceil(scheduled * 100 - 1e-7) - priorPayroll * 12;
      if (facts.jobs.length > 1 || p.employeeCeiling !== undefined) {
        const sourceRoom = cents(p.employeeCeiling, 'this paycheck’s annual employee ceiling') -
          Math.ceil(job.annualScheduled * 100 - 1e-7);
        annualRoom = Math.min(annualRoom, sourceRoom);
      }
      grossLimit = Math.min(gap, floor(annualRoom / 12), floor((job.annualPay - job.annualScheduled) * 100 / 12));
      if (p.matchOnly) grossLimit = Math.min(grossLimit, floor(matchRoom));
      // Match helps fund a goal but neither spends take-home pay nor consumes
      // the employee ceiling. Stop when the combined deposit fills the gap.
      if (goal && grossLimit > 0) {
        let low = 0, high = grossLimit;
        while (low < high) {
          const mid = low + Math.ceil((high - low) / 2);
          if (mid + matchAt(mid) <= gap) low = mid;
          else high = mid - 1;
        }
        grossLimit = low;
      }
    } else if (wrapper === '529' || retirementAccount) {
      annualRoom = cents(p.room, 'confirmed annual room after existing deposits');
      grossLimit = Math.min(gap, floor(annualRoom / 12));
    }
    if (reviewLimit !== undefined) grossLimit = Math.min(grossLimit, cents(reviewLimit, 'the reviewed gross amount'));
    if (gap <= 0) return { issue: 'No additional funding needed at the entered amounts.' };
    if (grossLimit <= 0) return { issue: 'No usable room under the annual, pay or match limits.' };
    if (!remaining) return { issue: 'Higher priorities used the monthly surplus.' };
    let gross = Math.min(grossLimit, remaining), tax = 0;
    if (job?.preTax) {
      const basis = facts.manual
        ? (preview.marginalRate === undefined ? undefined : { mode: 'observed' as const, marginalRate: preview.marginalRate })
        : facts.basis;
      if (!basis) return { issue: facts.manual ? 'Enter a marginal rate for observed take-home pay.' :
        'Enable household tax assumptions on all included Income plans to model pre-tax payroll.' };
      const fit = fitPayroll(basis, priorPreTax, grossLimit, remaining);
      gross = fit.grossCents;
      tax = fit.taxCents;
    }
    const cost = gross - tax;
    const match = matchAt(gross);
    if (![gross, cost, tax, match, gap].every(n => Number.isSafeInteger(n) && n >= 0) || !gross || cost > remaining)
      return { issue: 'Review amounts and tax assumptions.' };
    const allocation = account ? projectContribution({ account: account.account, deposit: gross / 100,
      household: account.useHousehold && account.household ? {
        ...account.household, others: account.household.others.map(a => simulated.get(a.id) ?? a)
      } : undefined }) : undefined;
    if (allocation && account) simulated.set(account.account.id, {
      ...account.account, amounts: allocation.after,
      speculative: account.account.speculative + allocation.changes.crypto
    });
    remaining -= cost;
    if (job) {
      jobs.add(job.id);
      priorPayroll += gross;
      if (job.preTax) priorPreTax += gross;
    }
    if (goal) goals.add(goal.id);
    if (account) accounts.add(account.account.id);
    return { proposal: { gross: gross / 100, cost: cost / 100, tax: tax / 100, match: match / 100,
      gap: gap / 100, unmet: Math.max(0, gap - gross - (goal ? match : 0)) / 100,
      annualRoom: annualRoom === undefined ? undefined : annualRoom / 100, allocation } };
  }
  const outcomes = !ready ? [] : preview.priorities.map((priority): Outcome => {
    try { return evaluate(priority); }
    catch (e) { return { issue: e instanceof Error ? e.message : 'Review the destination inputs.' }; }
  });
  return { capacity, blockers, outcomes, scheduled, left: ready ? remaining / 100 : null };
}
