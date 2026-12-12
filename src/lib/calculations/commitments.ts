import type { GlobalSettings, HouseholdCommitment as Record, RebalancePlan } from '@/types/chart';
import type { Paycheck } from './cashFlow';
import { effectiveMonthlyRate } from '../math/schedule';
import { portfolioTotal } from '../portfolioValue';

export const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
export const monthDate = (index: number) =>
  String(Math.floor(index / 12)) + '-' + String(index % 12 + 1).padStart(2, '0') + '-01';

export function activeRecords(settings: GlobalSettings) {
  const rows = settings.commitments ?? [];
  return rows.filter(r => r?.status === 'active' && Number.isFinite(r.grossMonthly) && r.grossMonthly > 0 &&
    typeof r.effectiveDate === 'string' && (!r.endDate || typeof r.endDate === 'string'));
}

export function applies(r: Record, month: number) {
  const start = monthIndex(r.effectiveDate);
  if (r.kind === 'withdrawal') return start === month;
  return start <= month && (!r.endDate || monthIndex(r.endDate) >= month);
}

export function monthlyDeposit(r: Record) {
  return r.grossMonthly + (r.matchMonthly ?? 0);
}

// Adjust the household copy of payroll. Keep the source paycheck intact for
// matching references to existing deductions and for standalone comparisons.
export function commitmentMonth(checks: Paycheck[], records: Record[], month: number, observed?: number) {
  const active = records.filter(r => applies(r, month));
  const issues: string[] = [];
  const warnings: string[] = [];
  const deposits = active.filter(r => r.kind === 'deposit' && r.channel === 'payroll');
  const jobs = active.filter(r => r.kind === 'job');
  const bank = active.reduce((sum, r) => sum + (r.channel === 'bank' && r.kind !== 'withdrawal' ? r.grossMonthly : 0), 0);
  let bridge = 0;
  const adjustments = new Map<string, number>();
  for (const r of deposits) {
    if (!checks.some(c => c.plan.id === r.sourceId && c.row.income > 0)) issues.push(r.label + ' · Paycheck unavailable. Review the dates.');
  }
  const updated = checks.map(({ plan, row }) => {
    const changes = jobs.filter(r => r.sourceId === plan.id);
    const payroll = deposits.filter(r => r.sourceId === plan.id);
    if (!changes.length && !payroll.length) return { plan, row };
    if (changes.length > 1) issues.push(plan.planName + ' · Pay changes overlap.');
    const d = plan.details;
    const preTax = d.taxType !== 'postTax';
    // A new salary resets the raise anniversary. Preserve the original
    // election schedule, including auto-escalation and fixed contributions.
    const years = changes.length ? Math.floor((month - monthIndex(changes[0].effectiveDate)) / 12) : 0;
    const income = changes.length ? changes[0].grossMonthly * 12 * (1 + d.raiseRate) ** years : row.income;
    if (!Number.isFinite(income) || income < 0) issues.push(plan.planName + ' · Check salary and raise assumptions.');
    const regular = !changes.length ? row.netContribution : Math.min(income,
      d.saveMode === 'fixed' ? d.saveAmount ?? 0 : income * (row.income ? row.netContribution / row.income : d.saveRate));
    const match = Math.min(regular, income * (d.employerMatchLimit ?? 0)) * (d.employerMatchRate ?? 0);
    adjustments.set(plan.id, (regular + match - row.netContribution - row.employerMatchAmount) / 12);
    let netContribution = regular, employerMatchAmount = match;
    if (changes.length && observed !== undefined) issues.push('Update observed pay to model a salary change.');
    for (const r of payroll) {
      if (!!r.preTax !== preTax) issues.push(r.label + ' · Payroll tax treatment changed.');
      if (observed !== undefined) {
        if (r.observedNet !== observed || (preTax && r.marginalRate === undefined)) {
          issues.push(r.label + ' · Observed pay changed. Check whether it includes this deduction before continuing.');
        } else {
          bridge += r.grossMonthly * (preTax ? 1 - r.marginalRate! : 1);
          warnings.push('Estimated payroll adjustment applied. Update observed pay and reconcile this commitment when the paycheck reflects it.');
        }
      } else if (r.observedNet !== undefined) issues.push(r.label + ' · Pay mode changed. Review the payroll commitment.');
      netContribution += r.grossMonthly * 12;
      employerMatchAmount += (r.matchMonthly ?? 0) * 12;
    }
    if (netContribution > income + .001) issues.push(plan.planName + ' · Payroll contributions exceed pay.');
    const tax = (income - (preTax ? netContribution : 0)) * d.taxRate;
    return { plan, row: { ...row, income, netContribution, employerMatchAmount, takeHome: income - netContribution - tax } };
  });
  return { updated, bank, bridge: Math.round(bridge * 100) / 100, issues, warnings, adjustments };
}

// One balance per account. Each month grows the previous closing balance,
// credits month-end deposits, then applies only explicitly dated withdrawals.
// Goal-specific deposits are tracked separately. Draws reduce remaining
// claims proportionally so two goals cannot both retain the withdrawn cash.
export function accountTimeline(plan: RebalancePlan, records: Record[], start: number, months: number,
  fallbackRate: number, claim?: { share: number; goalId: string; available: number }) {
  const relevant = records.filter(r => r.destinationAccountId === plan.id && (r.kind === 'deposit' || r.kind === 'withdrawal'));
  const growth = 1 + effectiveMonthlyRate(plan.details.targetAnnualReturn ?? fallbackRate);
  let balance = portfolioTotal(plan.details);
  let assigned = claim ? claim.share * claim.available : 0;
  const balances: number[] = [];
  const shortfalls: { proposalId: string; month: number; amount: number }[] = [];
  for (let i = 0; i < months; i++) {
    const month = start + i;
    balance *= growth;
    assigned *= growth;
    for (const r of relevant) {
      if (r.kind !== 'deposit' || !applies(r, month)) continue;
      const deposit = monthlyDeposit(r);
      balance += deposit;
      if (claim) assigned += deposit * (r.goalId ? Number(r.goalId === claim.goalId) : claim.share);
    }
    for (const r of relevant) {
      if (r.kind !== 'withdrawal' || !applies(r, month)) continue;
      const available = Math.max(0, balance - (plan.details.cashFloor ?? 0));
      const draw = Math.min(available, r.grossMonthly);
      if (draw < r.grossMonthly - .005) shortfalls.push({ proposalId: r.proposalId, month, amount: r.grossMonthly - draw });
      if (available > 0) assigned *= 1 - draw / available;
      balance -= draw;
    }
    balances.push(balance);
  }
  return { balances, assigned, shortfalls };
}
