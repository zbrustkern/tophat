'use client';

import { useEffect, useRef, useState } from 'react';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { activeRecords, monthDate, monthIndex } from '@/lib/calculations/commitments';
import type { Priority, Proposal } from '@/lib/calculations/nextDollar';
import type { NextDollarFacts } from '@/lib/nextDollarContext';
import { saveCommitment } from '@/lib/saveCommitment';
import { NextDollarRecommendations } from './NextDollarRecommendations';
import type { GlobalSettings, HouseholdCommitment, Plan } from '@/types/chart';

type Props = {
  facts: NextDollarFacts;
  settings: GlobalSettings;
  plans: Plan[];
  baseline: NonNullable<ReturnType<ReturnType<typeof useMasterCalculations>['calculateMasterData']>>;
  readOnly?: boolean;
};
const format = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (x: number) => Number.isFinite(x) ? format.format(x) : 'Unavailable';
const control = 'min-h-11 w-full min-w-0 rounded-sm border border-input bg-secondary px-3 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const button = 'min-h-11 min-w-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm border border-input px-3 text-primary hover:bg-primary/10 disabled:opacity-50';
const panel = 'min-w-0 rounded-sm border border-input bg-card p-4 sm:p-6 space-y-4 text-sm [overflow-wrap:anywhere]';
const month = (date: string) => date.slice(0, 7);

function Review({ settings, plans, facts, baseline, record, setRecord, dismiss, accept, locked, busy, error }: Props & {
  record: HouseholdCommitment; setRecord: (r: HouseholdCommitment) => void; dismiss: () => void;
  accept: () => void; locked: boolean; busy: boolean; error: string;
}) {
  const { calculateMasterData } = useMasterCalculations();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const start = monthIndex(facts.asOf);
  const offset = monthIndex(record.effectiveDate) - start;
  const withdrawal = record.kind === 'withdrawal';
  const job = record.kind === 'job';
  const end = record.endDate ? monthIndex(record.endDate) - start : withdrawal ? offset : 479;
  const issues: string[] = [];
  if (!Number.isInteger(offset) || offset < 0 || offset > 479 || !Number.isInteger(end) || end < offset || end > 479)
    issues.push('Choose a valid date range within the 40-year projection.');
  if (!job && !withdrawal && (end - offset >= 12 || (record.kind === 'debt' && end !== offset)))
    issues.push('Use up to 12 months for contributions and a single month for extra debt payments.');
  const goal = facts.goals.find(g => g.id === record.goalId);
  if (goal && end >= (goal.months ?? 0)) issues.push('The final deposit must fall within the goal horizon.');
  if (job && facts.manual) issues.push('This budget uses observed pay. Switch to modeled income to project a pay change.');
  const after = !issues.length ? calculateMasterData(plans,
    { ...settings, commitments: [...(settings.commitments ?? []), record] }, facts.asOf) : null;
  const beforeMonth = baseline.timeline.monthly[offset];
  const afterMonth = after?.timeline.monthly[offset];
  const milestone = Math.min(479, Math.max(offset, (baseline.milestone ? baseline.milestone.year - Number(facts.asOf.slice(0, 4)) : 1) * 12 - 1));
  if (after) {
    issues.push(...after.cashIssues);
    if (job && !after.incomeKnown) issues.push('Review the selected income source before changing pay.');
    if (!withdrawal && !job && after.timeline.monthly.slice(offset, end + 1).some(m => !Number.isFinite(m.surplus) || m.surplus < -.005))
      issues.push('This change would exceed available cash during the selected months.');
    if (!Number.isFinite(after.timeline.monthly[milestone].assets)) issues.push('Review household balances and growth assumptions.');
  }
  const source = plans.find(p => p.id === record.sourceId);
  const account = plans.find(p => p.id === record.destinationAccountId);
  const path = (data: Props['baseline']) => data.timeline.paths.find(a => a.id === record.destinationAccountId)?.balances[milestone];
  const comparison = after && afterMonth && beforeMonth ? [
    ['Monthly surplus in ' + month(record.effectiveDate), beforeMonth.surplus, afterMonth.surplus],
    ['Financial assets in ' + month(monthDate(start + milestone)), baseline.timeline.monthly[milestone].assets, after.timeline.monthly[milestone].assets],
    ...(baseline.retirement && after.retirement ? [['Initial retirement income per month · gross',
      baseline.retirement.end.conservativeIncome / 12, after.retirement.end.conservativeIncome / 12]] : []),
    ...(account ? [[account.planName + ' at that date', path(baseline), path(after)]] : [])
  ] as [string, number, number][] : [];
  return <section className={panel + ' border-primary/60'} aria-label="Review household change">
    <h3 ref={heading} tabIndex={-1} className="scroll-mt-40 font-display text-xl text-primary">Review · {record.label}</h3>
    <p>{source?.planName} {account && account.id !== source?.id && ' → ' + account.planName} · {job ? 'New gross pay' : withdrawal ? 'One-time withdrawal' :
      record.channel === 'payroll' ? 'Payroll contribution' : 'Bank transfer'} · {money(record.grossMonthly)}{!withdrawal && ' per month'}</p>
    <p className="text-muted-foreground">This preview compares one change with the current household. Other unaccepted priorities are excluded. Monthly amounts apply at month end.</p>
    <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label>Effective month<input className={control} type="month" min={month(facts.asOf)} value={month(record.effectiveDate)}
        onChange={e => setRecord({ ...record, effectiveDate: e.target.value ? e.target.value + '-01' : '' })}/></label>
      {!withdrawal && <label>Last month, inclusive{job && ' (optional)'}<input className={control} type="month" min={month(record.effectiveDate)}
        value={record.endDate ? month(record.endDate) : ''} onChange={e => setRecord({ ...record, endDate: e.target.value ? e.target.value + '-01' : undefined })}/></label>}
    </fieldset>
    {withdrawal && <p>Withdrawals follow growth and deposits. The cash floor stays protected. Shared goal claims decrease proportionally. Withdrawal taxes and fees are unmodeled.</p>}
    {job && <p>Gross pay replaces this job’s salary for the selected months. Annual raises restart on the new pay anniversary. The savings election, escalation and match formula still apply.</p>}
    {record.channel === 'payroll' && !job && <p>Employer match · {money(record.matchMonthly ?? 0)}/mo.
      {facts.manual ? ' The estimated cost uses your observed pay and supplied rate. Update the paycheck and reconcile the deduction when it appears.' :
        ' Household tax is recomputed with the new deduction.'}</p>}
    {record.payrollCeiling !== undefined && <p>Confirmed annual employee ceiling · {money(record.payrollCeiling)}
      {record.employeeCeiling !== undefined && ' · This job ' + money(record.employeeCeiling)}</p>}
    {record.allocation && <p>First deposit · {Object.entries(record.allocation).map(([k, v]) => k + ' ' + money(v)).join(' · ')}. The account’s growth assumption applies after deposit.</p>}
    {comparison.map(([label, before, next]) => <div key={label} className="border-t border-white/15 pt-2">
      <p>{label}</p><p className="text-lg tabular-nums">{money(before)} → <span className="text-primary">{money(next)}</span></p>
    </div>)}
    {afterMonth && beforeMonth && record.kind === 'deposit' && <p>Monthly take-home cost · {money(beforeMonth.surplus - afterMonth.surplus)}
      {record.preTax && ' · Estimated tax savings ' + money(record.grossMonthly - beforeMonth.surplus + afterMonth.surplus)}</p>}
    {after && facts.goals.map(g => {
      const next = after.goalResults.find(item => item.plan.id === g.id);
      if (next?.required == null || g.required == null || Math.abs(next.required - g.required) < .005) return null;
      return <p key={g.id}>{g.name} · Additional monthly requirement after scheduled changes · {money(g.required)} → {money(next.required)}</p>;
    })}
    {Array.from(new Set(issues)).map(issue => <p role="alert" className="text-warning" key={issue}>{issue}</p>)}
    {error && <p className="text-warning" role="alert">{error}</p>}
    <p>{locked ? 'Preview only. Sign in to a live account to save a household schedule.' : 'Adoption updates your household projection only. No money moves and no standalone plan changes.'}</p>
    <div className="flex flex-wrap gap-3">
      <button disabled={busy} className={button} onClick={dismiss}>Dismiss</button>
      {!locked && <button className={button + ' bg-primary/10'} disabled={busy || !!issues.length || !after} onClick={accept}>
        {busy ? 'Saving…' : 'Adopt into household'}</button>}
    </div>
  </section>;
}

export function HouseholdChanges(props: Props) {
  const { plans, settings, facts, readOnly } = props;
  const finance = useFinanceScope();
  const locked = !!readOnly || finance.scope.kind !== 'account';
  const reviewTrigger = useRef<HTMLElement | null>(null);
  const [record, setRecord] = useState<HouseholdCommitment | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [event, setEvent] = useState<'withdrawal' | 'job'>('withdrawal');
  const [sourceId, setSourceId] = useState('');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const start = monthIndex(facts.asOf);
  const active = activeRecords(settings);
  const choices = event === 'job' ? facts.jobs : facts.accounts.filter(a => !a.issue && a.account.wrapper === 'taxable' && !a.account.reserve).map(a => a.account);
  function review(p: Priority, proposal: Proposal, title: string, marginalRate?: number, payrollCeiling?: number) {
    const job = facts.jobs.find(j => j.id === p.jobId);
    const goal = facts.goals.find(g => g.id === p.goalId);
    const months = p.kind === 'debt' ? 1 : Math.min(12, goal?.months ?? 12);
    setError('');
    setRecord({
      proposalId: p.proposalId!, label: title, status: 'active', channel: job ? 'payroll' : 'bank',
      kind: p.kind === 'debt' || p.kind === 'liquidity' ? p.kind : 'deposit',
      sourceId: job?.id ?? props.baseline.selected.budget!.id, destinationAccountId: p.accountId, goalId: p.goalId,
      effectiveDate: monthDate(start), endDate: monthDate(start + months - 1),
      grossMonthly: proposal.gross, matchMonthly: proposal.match, preTax: job?.preTax,
      payrollCeiling: job ? payrollCeiling : undefined, employeeCeiling: job ? p.employeeCeiling : undefined,
      observedNet: job && facts.manual ? props.baseline.selected.budget?.details.monthlyTakeHome : undefined,
      marginalRate: job?.preTax && facts.manual ? marginalRate : undefined,
      allocation: proposal.allocation?.changes
    });
  }
  async function save(item: HouseholdCommitment, reverse = false) {
    if (saving.current || locked || !finance.isCurrentScope()) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await saveCommitment({ ...finance, settings, plans, record: item, reverse });
      if (finance.isCurrentScope()) setRecord(null);
    } catch (e) {
      if (finance.isCurrentScope()) setError(e instanceof Error ? e.message : 'Could not save. Review and retry.');
    } finally {
      saving.current = false;
      if (finance.isCurrentScope()) setBusy(false);
    }
  }
  return <div className="space-y-4">
    {!!active.length && <section className={panel}>
      <h2 className="font-display text-xl">Household schedule</h2>
      <p className="text-muted-foreground">Reversing removes the change from the projection. Saved plans and actual account balances stay intact.</p>
      {active.map(r => <div key={r.proposalId} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3">
        <div><strong>{r.label}</strong> · {money(r.grossMonthly)}{r.kind !== 'withdrawal' && '/mo'}
          <p>{month(r.effectiveDate)}{r.endDate && ' through ' + month(r.endDate)} · {r.channel === 'payroll' ? 'Payroll' : 'Bank'}
            {r.destinationAccountId && ' · ' + (plans.find(p => p.id === r.destinationAccountId)?.planName ?? 'Missing account')}</p></div>
        {!locked && <button className={button} disabled={busy || !!record} onClick={() => save(r, true)}>Reverse change</button>}
      </div>)}
      {error && !record && <p role="alert">{error}</p>}
    </section>}
    <div hidden={!!record} className="space-y-4">
      <NextDollarRecommendations facts={facts} onReview={(...args) => { reviewTrigger.current = document.activeElement as HTMLElement; review(...args); }}/>
      <details className={panel}>
        <summary className="min-h-11 cursor-pointer py-2 font-display text-lg text-primary">Schedule a pay change or withdrawal</summary>
        <p>Preview an updated salary or a one-time expense from a selected taxable account. A goal deadline alone never withdraws money.</p>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label>Change<select className={control} value={event} onChange={e => {
            setEvent(e.target.value as typeof event); setSourceId(''); setAmount(''); setPurpose('');
          }}><option value="withdrawal">Account withdrawal</option><option value="job">Salary change</option></select></label>
          <label>Source<select className={control} value={sourceId} onChange={e => setSourceId(e.target.value)}>
            <option value="">Choose a source</option>{choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <label>{event === 'job' ? 'New gross monthly pay' : 'Withdrawal amount'} ($)<input className={control} type="number" inputMode="decimal" min="0" step=".01" value={amount} onChange={e => setAmount(e.target.value)}/></label>
          <label>Purpose (optional)<input className={control} maxLength={100} value={purpose} onChange={e => setPurpose(e.target.value)}/></label>
        </div>
        <button className={button} disabled={!sourceId || !Number.isFinite(+amount) || +amount <= 0 || Math.round(+amount * 100) / 100 !== +amount}
          onClick={() => {
            reviewTrigger.current = document.activeElement as HTMLElement;
            setError('');
            setRecord({ proposalId: crypto.randomUUID(), label: purpose.trim() || (event === 'job' ? 'Salary change' : 'Withdrawal'),
              kind: event, status: 'active', channel: event === 'job' ? 'payroll' : 'bank', sourceId,
              destinationAccountId: event === 'withdrawal' ? sourceId : undefined, grossMonthly: +amount,
              effectiveDate: monthDate(start) });
          }}>Review schedule</button>
      </details>
    </div>
    {record && <Review {...props} record={record} setRecord={setRecord} dismiss={() => { setError(''); setRecord(null); requestAnimationFrame(() => reviewTrigger.current?.focus()); }}
      locked={locked} busy={busy} error={error} accept={() => save(record)}/>}
  </div>;
}
