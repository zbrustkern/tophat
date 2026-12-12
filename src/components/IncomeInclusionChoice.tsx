'use client';

import { useId, useState } from 'react';
import type { GlobalSettings, IncomePlan, IncomeReplacement } from '@/types/chart';
import { incomeInclusion } from '@/lib/incomeReconciliation';

type Selection = NonNullable<GlobalSettings['activePlans']>;
const control = 'rounded-sm border border-deco-gold/30 bg-zinc-950 px-2 py-1 text-sm text-zinc-200';

export function IncomeInclusionChoice({ plan, sources, active, disabled, onInclude }: {
  plan: IncomePlan; sources: IncomePlan[]; active: Selection; disabled: boolean;
  onInclude: (patch: Selection) => void;
}) {
  const id = useId();
  const existing = active.incomeReplacements?.find(c => c.entityId === plan.id);
  const estimates = sources.filter(p => p.id !== plan.id && p.details.householdEstimate);
  const [mode, setMode] = useState<IncomeReplacement['mode']>(existing?.mode ?? (estimates.length ? 'portion' : 'additional'));
  const [target, setTarget] = useState(existing && existing.mode !== 'additional' ? existing.replacesEntityId : estimates.length === 1 ? estimates[0].id : '');
  const [amount, setAmount] = useState(existing?.mode === 'portion' ? String(existing.annualAmount) : '');
  const [attempted, setAttempted] = useState(false);
  const candidates = sources.filter(p => p.id !== plan.id && (mode !== 'portion' || p.details.householdEstimate));
  const decision: IncomeReplacement = mode === 'additional' ? { entityId: plan.id, mode }
    : mode === 'portion' ? { entityId: plan.id, mode, replacesEntityId: target, annualAmount: Number(amount) }
    : { entityId: plan.id, mode, replacesEntityId: target };
  let patch: Selection | undefined;
  let issue = '';
  try { patch = incomeInclusion(plan, sources, active, decision); }
  catch (error) { issue = error instanceof Error ? error.message : 'Review the income choices.'; }
  const source = candidates.find(p => p.id === target);
  const replaced = mode === 'portion' ? Number(amount) : mode === 'whole' ? source?.details.income ?? 0 : 0;
  const money = (value: number) => '$' + value.toLocaleString('en-US', { maximumFractionDigits: 2 });

  return <details className="min-w-0 rounded-sm border border-deco-gold/20 bg-zinc-950/60 px-3 py-2 text-sm">
    <summary className="cursor-pointer text-deco-gold">{sources.some(p => p.id === plan.id) ? 'Review income choice' : 'Choose income inclusion'}</summary>
    <fieldset disabled={disabled} className="mt-2 flex max-w-xl flex-wrap items-end gap-2 disabled:opacity-50">
      <label htmlFor={id + '-mode'} className="grid gap-1 text-xs text-zinc-400">How should this job count?
        <select id={id + '-mode'} className={control} value={mode} onChange={event => { setMode(event.target.value as typeof mode); setAttempted(false); }}>
          <option value="portion">Replace an annual portion</option>
          <option value="whole">Replace an entire source</option>
          <option value="additional">Additional job / side gig</option>
        </select>
      </label>
      {mode !== 'additional' && <label htmlFor={id + '-source'} className="grid min-w-0 gap-1 text-xs text-zinc-400">Source to replace
        <select id={id + '-source'} className={control + ' max-w-full'} value={target} onChange={event => { setTarget(event.target.value); setAttempted(false); }}>
          <option value="">Choose a source</option>
          {candidates.map(p => <option key={p.id} value={p.id}>{p.planName}</option>)}
        </select>
      </label>}
      {mode === 'portion' && <label htmlFor={id + '-amount'} className="grid gap-1 text-xs text-zinc-400">Annual estimate covered ($)
        <input id={id + '-amount'} className={control + ' w-40'} type="number" min="0.01" step="any" value={amount}
          onChange={event => { setAmount(event.target.value); setAttempted(false); }}/>
      </label>}
      <button type="button" className="rounded-sm border border-deco-gold/50 px-3 py-1 text-deco-gold disabled:opacity-50"
        onClick={() => { setAttempted(true); if (patch) onInclude(patch); }}>Confirm income choice</button>
    </fieldset>
    <p className="mt-2 max-w-xl text-xs text-zinc-400">{mode === 'additional'
      ? `${money(plan.details.income)}/year adds to included income.`
      : source && patch ? `${money(replaced)}/year of ${source.planName} is replaced by ${money(plan.details.income)}/year from this job. Unclaimed earnings keep their horizon.`
      : 'Choose the amount this job covers in the original estimate, which may differ from its new salary.'}
      {' '}Changes apply to the full projected schedule. Source opening balances remain. Enter only a separate balance for this job.</p>
    {attempted && issue && <p role="alert" className="mt-2 max-w-xl text-xs text-amber-200">{issue}</p>}
  </details>;
}
