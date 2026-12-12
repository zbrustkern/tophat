import type { BudgetPlan, GlobalSettings, IncomeChartData, IncomePlan, RebalancePlan, SavingsPlan, CollegePlan } from '@/types/chart';
import { annualCashFlow, type Paycheck } from './cashFlow';
import { accountTimeline, activeRecords, applies, commitmentMonth, monthDate, monthIndex, monthlyDeposit } from './commitments';
import { effectiveMonthlyRate } from '../math/schedule';

type Stream = { plan: IncomePlan; rows: IncomeChartData[] };
type Input = {
  start: number; settings: GlobalSettings; streams: Stream[]; accounts: RebalancePlan[];
  goals: (SavingsPlan | CollegePlan)[]; budget: BudgetPlan; manual: boolean; annualBills: number;
};

// A current month is an annualized run rate. For charts, average the dated
// paychecks first so a midyear change uses a single annual filing-unit estimate.
export function householdTimeline({ start, settings, streams, accounts, goals, budget, manual, annualBills }: Input) {
  const records = activeRecords(settings);
  const issues = new Set<string>();
  const paths = accounts.map(p => {
    const rate = p.details.targetAnnualReturn ?? settings.returnRate;
    if (!Number.isFinite(rate) || rate <= -1) {
      issues.add(p.planName + ' · Review the account return before projecting deposits.');
      return { id: p.id, balances: Array<number>(480).fill(NaN), shortfalls: [] };
    }
    const path = accountTimeline(p, records, start, 480, settings.returnRate);
    for (const s of path.shortfalls) issues.add(p.planName + ' · Withdrawal short by $' + s.amount.toFixed(2) + ' in ' + monthDate(s.month).slice(0, 7));
    return { id: p.id, ...path };
  });
  for (const r of records) {
    if (r.kind === 'job') {
      const stream = streams.find(s => s.plan.id === r.sourceId);
      if (!stream || !stream.rows[1] || monthIndex(r.effectiveDate) - start >= (stream.rows.length - 1) * 12)
        issues.add(r.label + ' · Pay change has no active paycheck. Review the job and date.');
    }
    if (r.destinationAccountId && !accounts.some(a => a.id === r.destinationAccountId)) issues.add(r.label + ' · Account missing or excluded.');
    if (r.goalId && !goals.some(g => g.id === r.goalId)) issues.add(r.label + ' · Goal missing or excluded.');
    if (r.channel === 'bank' && r.sourceId !== budget.id && r.kind !== 'withdrawal') issues.add(r.label + ' · Review the selected budget.');
  }
  const streamBalances = new Map<string, number>();
  const extra = new Map<string, number>();
  const monthly: { surplus: number; assets: number }[] = [];
  const annual = [];
  const outside = records.filter(r => !r.destinationAccountId && (r.kind === 'deposit' || r.kind === 'liquidity'));
  const retirementDeposits = new Set(outside.filter(r => r.kind === 'deposit' && (r.goalId
    ? goals.some(g => g.id === r.goalId && g.planType === 'savings' && g.details.goalType === 'income_stream')
    : r.channel === 'payroll' && streams.some(s => s.plan.id === r.sourceId))));
  for (let year = 1; year <= 40; year++) {
    const checks = streams.flatMap(({ plan, rows }) => rows[year] ? [{ plan, row: rows[year] }] : []);
    const working = streams.length ? checks.length > 0 : year <= settings.retirementAge - settings.currentAge;
    const totals: Paycheck[] = checks.map(({ plan, row }) => ({ plan, row: { ...row } }));
    let outflows = 0, observedCost = 0, retirementBalance = 0, initialPayroll = 0;
    for (let i = 0; i < 12; i++) {
      const index = monthly.length, month = start + index;
      const m = commitmentMonth(checks, records, month, manual ? budget.details.monthlyTakeHome : undefined);
      if (i === 0) {
        const otherPayroll = records.reduce((sum, r) => r.channel === 'payroll' && r.kind === 'deposit' &&
          applies(r, month) && !retirementDeposits.has(r) ? sum + r.grossMonthly * 12 : sum, 0);
        initialPayroll = m.updated.reduce((n, c) => n + c.row.netContribution, 0) - otherPayroll;
      }
      m.issues.forEach(issue => issues.add(issue));
      for (const r of records) {
        if (r.kind !== 'deposit' || r.channel !== 'payroll' || !applies(r, month)) continue;
        const total = m.updated.reduce((n, check) => n + check.row.netContribution, 0);
        const employee = m.updated.find(check => check.plan.id === r.sourceId)?.row.netContribution ?? 0;
        if ((r.payrollCeiling !== undefined && total > r.payrollCeiling + .001) ||
            (r.employeeCeiling !== undefined && employee > r.employeeCeiling + .001)) {
          issues.add(r.label + ' · Scheduled payroll exceeds a confirmed annual ceiling. Review overlapping dates.');
        }
      }
      m.updated.forEach(({ row }, j) => {
        totals[j].row.income += (row.income - checks[j].row.income) / 12;
        totals[j].row.netContribution += (row.netContribution - checks[j].row.netContribution) / 12;
        totals[j].row.takeHome += (row.takeHome - checks[j].row.takeHome) / 12;
      });
      outflows += m.bank;
      observedCost += m.bridge;
      const current = annualCashFlow(m.updated, working ? settings : null, working ? budget : undefined, annualBills);
      retirementBalance = 0;
      let assets = paths.reduce((sum, a) => sum + a.balances[index], 0);
      for (const { plan, rows } of streams) {
        const last = rows.at(-1);
        if (!last) continue;
        const row = rows[year];
        const rate = row?.portfolioReturn ?? (plan.details.useGlobalSettings === false ? plan.details.returnRate : settings.returnRate);
        const prior = streamBalances.get(plan.id) ?? rows[0].balance;
        const value = prior * (1 + effectiveMonthlyRate(rate)) +
          (row ? (row.netContribution + row.employerMatchAmount) / 12 : 0) + (m.adjustments.get(plan.id) ?? 0);
        streamBalances.set(plan.id, value);
        retirementBalance += value;
        assets += value;
      }
      for (const r of outside) {
        const goal = goals.find(g => g.id === r.goalId);
        const stream = streams.find(s => s.plan.id === r.sourceId);
        const rate = goal ? (goal.details.useGlobalSettings === false ? goal.details.returnRate : settings.returnRate)
          : stream ? (stream.plan.details.useGlobalSettings === false ? stream.plan.details.returnRate : settings.returnRate) : 0;
        if (!Number.isFinite(rate) || rate <= -1) {
          issues.add(r.label + ' · Review the growth assumption.');
          continue;
        }
        const value = (extra.get(r.proposalId) ?? 0) * (1 + effectiveMonthlyRate(rate)) +
          (applies(r, month) ? monthlyDeposit(r) : 0);
        extra.set(r.proposalId, value);
        // An explicit goal controls attribution. A reserve or a college deposit
        // does not become retirement income merely because it came from pay.
        if (retirementDeposits.has(r)) retirementBalance += value;
        assets += value;
      }
      monthly.push({ surplus: current.netCashFlow / 12 - m.bridge - m.bank, assets });
    }
    const flow = annualCashFlow(totals, working ? settings : null, working ? budget : undefined, annualBills + outflows);
    annual.push({ ...flow, retirementBalance, initialPayroll, takeHome: flow.takeHome - observedCost, netCashFlow: flow.netCashFlow - observedCost,
      savingsBalance: monthly[monthly.length - 1].assets });
  }
  return { annual, monthly, paths, issues: Array.from(issues) };
}
