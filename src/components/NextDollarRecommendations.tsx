'use client';

import { useState } from 'react';
import { nextDollar, type Priority, type Preview, type Proposal } from '@/lib/calculations/nextDollar';
import type { NextDollarFacts } from '@/lib/nextDollarContext';
import { labels } from '@/lib/calculations/contribution';
import { wrapperNames } from './ContributionPolicyFields';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (amount: number) => dollars.format(amount);
const field = 'min-w-0 w-full min-h-11 rounded-sm border border-input bg-secondary px-3 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const button = 'min-h-11 min-w-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-w-full rounded-sm border border-input px-3 text-primary hover:bg-primary/10 disabled:opacity-40';
const check = 'flex min-h-11 items-center gap-3';
const start: Preview = { confirmed: false, priorities: [] };
const kinds = { goal: 'Goal', debt: 'Extra debt payment', liquidity: 'Cash buffer', account: 'Portfolio deposit', payroll: 'Payroll contribution' };
type Edit = (changes: Partial<Priority>) => void;

function Amount({ label, value, change }: { label: string; value?: number; change: (value?: number) => void }) {
  return <label className="grid min-w-0 gap-1">{label}
    <input className={field} type="number" inputMode="decimal" min="0" step="any" value={value ?? ''}
      onChange={e => change(e.target.value === '' ? undefined : e.target.valueAsNumber)}/>
  </label>;
}

function Destination({ facts, p, edit }: { facts: NextDollarFacts; p: Priority; edit: Edit }) {
  const goal = facts.goals.find(g => g.id === p.goalId);
  const account = facts.accounts.find(a => a.account.id === p.accountId);
  const wrapper = account?.account.wrapper;
  const job = facts.jobs.find(j => j.id === p.jobId);
  const retirementAccount = wrapper === 'preTax' || wrapper === 'postTax';
  const viaPayroll = p.channel === 'payroll' || p.kind === 'payroll';
  const canAssignJob = viaPayroll || (goal?.retirement && !goal.linked);
  return <>
    {goal && !goal.issue && goal.required !== null && <p>Target · {money(goal.required)}/mo over {goal.months} months before existing deposits.</p>}
    <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {(p.kind === 'account' || goal?.linked) && <label className="grid min-w-0 gap-1">Destination account
        <select className={field} value={p.accountId ?? ''} onChange={e => edit({ accountId: e.target.value, channel: 'bank', jobId: undefined, room: undefined, employeeCeiling: undefined, matchOnly: false, eligible: false, funded: undefined })}>
          <option value="">Choose an account</option>
          {facts.accounts.filter(a => !goal || goal.eligible.includes(a.account.id)).map(({ account: a }) =>
            <option key={a.id} value={a.id}>{a.name} · {a.wrapper ? wrapperNames[a.wrapper] : 'Type needed'}</option>)}
        </select>
      </label>}
      {retirementAccount && <label className="grid min-w-0 gap-1">Funding channel
        <select className={field} value={p.channel ?? 'bank'} onChange={e => edit({ channel: e.target.value as Priority['channel'],
          jobId: undefined, room: undefined, employeeCeiling: undefined, matchOnly: false, eligible: false, funded: undefined })}>
          <option value="bank">Bank transfer</option><option value="payroll">Payroll</option>
        </select>
      </label>}
      {canAssignJob && <label className="grid min-w-0 gap-1">Payroll source
        <select className={field} value={p.jobId ?? ''} onChange={e => edit({ jobId: e.target.value, eligible: false, employeeCeiling: undefined, matchOnly: false, funded: undefined })}>
          <option value="">{viaPayroll ? 'Choose a paycheck' : 'No payroll assignment'}</option>
          {facts.jobs.map(j => <option key={j.id} value={j.id}>{j.name} · {j.preTax ? 'Pre-tax' : 'After-tax'}</option>)}
        </select>
      </label>}
      {job && facts.jobs.length > 1 && <Amount label="This job’s annual employee ceiling ($)" value={p.employeeCeiling}
        change={employeeCeiling => edit({ employeeCeiling })}/>}
      {goal ? <Amount label={job ? 'Other funding already in budget ($/mo)' : 'Already funded ($/mo)'} value={p.funded} change={funded => edit({ funded })}/> :
        <Amount label="Requested amount ($/mo)" value={p.amount} change={amount => edit({ amount })}/>}
      {p.kind === 'debt' && <Amount label="Outstanding debt ($)" value={p.balance} change={balance => edit({ balance })}/>}
      {(wrapper === '529' || (retirementAccount && !viaPayroll)) && <Amount label="Annual room after commitments ($)" value={p.room} change={room => edit({ room })}/>}
    </div>
    {retirementAccount && !viaPayroll && <p>Bank transfers use take-home cash. No deduction or employer match is assumed.</p>}
    {goal && <p className="text-muted-foreground">{job
      ? 'The chosen paycheck and its existing match count automatically. Enter only additional confirmed funding.'
      : 'Enter other funding already covered by pay or bills, including any match. Exclude adopted deposits shown in the schedule. Use 0 if none. Planned amounts alone do not count.'}</p>}
    {job && <>
      <p className="text-muted-foreground">{job.preTax ? 'Pre-tax' : 'After-tax'} payroll · {money(job.annualScheduled / 12)}/mo scheduled ({money(job.annualScheduled)}/year). {job.rate && job.limit
        ? 'Match assumption · ' + Number((job.rate * 100).toFixed(3)) + '% up to ' + Number((job.limit * 100).toFixed(3)) + '% of pay.'
        : 'No employer match assumed.'}</p>
      {!!job.rate && <label className={check}><input type="checkbox" checked={!!p.matchOnly} onChange={e => edit({ matchOnly: e.target.checked })}/>Stop at the remaining match threshold</label>}
    </>}
    {p.kind === 'debt' && <p>Extra payment only. Include the required minimum in Budget first.</p>}
    {goal && !goal.linked && !job && <p>Cash earmark only. No account or tax benefit assumed.</p>}
    <label className={check}><input type="checkbox" checked={!!p.eligible} onChange={e => edit({ eligible: e.target.checked })}/>
      I confirm eligibility, room and existing funding for this use.</label>
  </>;
}

export function NextDollarRecommendations({ facts, onReview }: {
  facts: NextDollarFacts;
  onReview?: (priority: Priority, proposal: Proposal, title: string, marginalRate?: number, payrollCeiling?: number) => void;
}) {
  const [input, setInput] = useState<Preview>(start);
  const { priorities } = input;
  const set = (patch: Partial<Preview>) => setInput(previous => ({ ...previous, ...patch }));
  const result = nextDollar(facts, input);
  const payroll = priorities.some(p => !!p.jobId);
  const add = (priority: Priority) => set({ priorities: [...priorities, { ...priority, proposalId: crypto.randomUUID() }] });
  function move(index: number, offset: number) {
    const rows = [...priorities];
    rows.splice(index + offset, 0, ...rows.splice(index, 1));
    set({ priorities: rows });
  }

  return <section aria-labelledby="next-dollar" className="scroll-mt-40 min-w-0 space-y-4 rounded-sm border border-primary/40 bg-card p-4 text-sm text-foreground tabular-nums sm:p-6 [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="next-dollar" className="font-display text-2xl font-semibold">Next Dollar</h2>
        <p className="mt-1 text-muted-foreground">Try a monthly plan in your priority order. Nothing is saved or transferred.</p>
      </div>
      {(input.confirmed || priorities.length > 0) && <button className={button} onClick={() => setInput(start)}>Reset preview</button>}
    </header>
    {result.capacity === null ? <div role="status" className="space-y-1 text-warning">
      {result.blockers.map((reason, i) => <p key={i}>{reason}</p>)}
      <p>Review your budget and household selections before comparing uses.</p>
    </div> : <>
      <div className="flex flex-wrap justify-between gap-3 border-y border-white/15 py-4">
        <div><p className="text-muted-foreground">Monthly surplus after bills</p><p className="text-xl font-semibold text-primary">{money(result.capacity)}</p></div>
        {result.left !== null && <div aria-live="polite"><p className="text-muted-foreground">Still available each month</p><p className="text-xl font-semibold">{money(result.left)}</p></div>}
      </div>
      <p className="text-muted-foreground">{facts.incomeSource} · {money(facts.annualSurplus)} annual surplus divided by 12, rounded down to cents.</p>
      <label className={check}><input type="checkbox" checked={input.confirmed} onChange={e => set({ confirmed: e.target.checked })}/>
        I’ve checked take-home pay, bills and existing commitments for this preview.</label>
      {input.confirmed && <>
        <div className="space-y-2">
          <h3 className="font-display text-lg">Add a priority</h3>
          <div className="flex flex-wrap gap-2">
            {facts.goals.map(g => <button key={g.id} className={button} disabled={priorities.some(p => p.goalId === g.id) || !!g.issue}
              onClick={() => add({ kind: 'goal', goalId: g.id })}>{g.name}</button>)}
            {(['liquidity', 'debt', 'account', 'payroll'] as const).map(kind =>
              (kind === 'account' ? facts.accounts.length > 0 : kind === 'payroll' ? facts.jobs.length > 0 : true) &&
              <button key={kind} className={button} onClick={() => add({ kind })}>{kinds[kind]}</button>)}
          </div>
          {facts.accountIssues.map((issue, i) => <p key={i} className="text-warning">{issue}</p>)}
          {facts.goals.map(g => g.issue && <p key={g.id} className="text-warning">{g.name} · {g.issue}</p>)}
          <p className="text-muted-foreground">Each ready priority uses the cash left by those above it. Incomplete priorities are skipped. Use each account and paycheck once.</p>
        </div>
        {payroll && <div className="grid gap-3 border-t border-white/15 pt-4 sm:grid-cols-2">
          <Amount label="Combined annual employee ceiling ($)" value={input.payrollCeiling} change={payrollCeiling => set({ payrollCeiling })}/>
          <p>Enter your shared ceiling after outside commitments. We subtract {money(result.scheduled)} scheduled across selected paychecks and spread remaining room over 12 months. For multiple jobs, enter each source limit before scheduled payroll too.</p>
          {facts.manual ? <Amount label="Assumed marginal rate (%)" value={input.marginalRate === undefined ? undefined : input.marginalRate * 100}
            change={value => set({ marginalRate: value === undefined ? undefined : value / 100 })}/> :
            <p className="sm:col-span-2">Pre-tax estimates use the difference in annual household income tax under Tophat’s simplified model. Actual withholding may differ.</p>}
        </div>}
        {priorities.map((p, i) => {
          const row = result.outcomes[i];
          const proposal = row && 'proposal' in row ? row.proposal : null;
          const mix = proposal?.allocation?.changes;
          const title = facts.goals.find(g => g.id === p.goalId)?.name ?? kinds[p.kind];
          return <article key={p.proposalId} className="min-w-0 space-y-3 rounded-sm border border-input bg-background p-3 sm:p-4">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg">{i + 1}. {title}</h3>
              <div className="flex flex-wrap gap-1">
                <button className={button} aria-label={'Move ' + title + ' up'} disabled={!i} onClick={() => move(i, -1)}>↑</button>
                <button className={button} aria-label={'Move ' + title + ' down'} disabled={i === priorities.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button className={button} onClick={() => set({ priorities: priorities.filter((_, n) => n !== i) })}>Remove</button>
              </div>
            </header>
            <Destination p={p} facts={facts} edit={patch => set({ priorities: priorities.map((r,n) => n === i ? { ...r, ...patch } : r) })}/>
            {row && 'issue' in row && <p className="text-warning" role="status">{row.issue}</p>}
            {proposal && <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-input pt-3 lg:grid-cols-4">
                {Object.entries({ 'Take-home cost': proposal.cost, 'Gross contribution': proposal.gross,
                  'Estimated tax savings': proposal.tax, 'Employer match': proposal.match }).map(([label, value]) =>
                  <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold text-primary">{money(value)}/mo</dd></div>)}
              </dl>
              <p>{p.kind === 'goal' ? 'Monthly funding gap' : 'Monthly request'} · {money(proposal.gap)} → {money(proposal.unmet)} remaining.
                {proposal.annualRoom !== undefined && ' Annual room before this priority · ' + money(proposal.annualRoom) + '.'}</p>
              {onReview && <button className={button} onClick={() => {
                // Review one change against the persisted baseline. Other preview
                // cards may have consumed shared tax brackets or allocation gaps.
                const single = nextDollar(facts, { ...input, priorities: [p] }, proposal.gross).outcomes[0];
                if (single && 'proposal' in single) onReview(p, single.proposal, title, input.marginalRate, input.payrollCeiling);
              }}>Review this change</button>}
              {mix && <div className="space-y-1 text-muted-foreground">
                <p>Portfolio preview · gross deposit only, excluding any employer match</p>
                <p>{Object.entries(labels).map(([key, label]) => label + ' ' + money(mix[key as keyof typeof mix])).join(' · ')}</p>
                {!!proposal.allocation?.floorShortfall && <p>Protected cash still short by {money(proposal.allocation.floorShortfall)}.</p>}
              </div>}
            </>}
          </article>;
        })}
      </>}
    </>}
  </section>;
}
