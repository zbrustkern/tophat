'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { GlobalSettings, Plan } from '@/types/chart';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { useSettings } from '@/contexts/SettingsContext';
import { inclusion } from '@/lib/dashboardPlans';
import { selectHousehold } from '@/lib/householdSelection';
import { saveHouseholdInclusion, selectionVersion } from '@/lib/saveHouseholdInclusion';
import { plannerPaths, planHref } from '@/hooks/usePlanNavigation';
import { IncomeInclusionChoice } from './IncomeInclusionChoice';
import { Button } from './ui/button';

type Selection = NonNullable<GlobalSettings['activePlans']>;
type Household = ReturnType<typeof selectHousehold>;

// Parent keys this editor by scope, settings and source inputs. A changed profile,
// selection or source remounts it; old async completions cannot affect new choices.
export function HouseholdIncomeChoices({ plans, selected, settings, disabled }: {
  plans: Plan[]; selected: Household; settings: GlobalSettings; disabled: boolean;
}) {
  const finance = useFinanceScope();
  const { updateSettings } = useSettings();
  const mounted = useRef(true);
  const locked = useRef(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const pending = plans.flatMap(plan => {
    const choice = inclusion(plan, selected);
    return choice ? [{ plan, ...choice }] : [];
  });
  const review = selected.incomeSources.filter(p => !p.details.householdEstimate);
  const hasClaims = !!settings.activePlans?.incomeReplacements?.length;
  const writable = !disabled && finance.scope.kind !== 'demo' && finance.scope.kind !== 'loading';
  async function save(patch: Selection) {
    if (!writable || locked.current || !mounted.current || !finance.isCurrentScope()) return;
    if (selectionVersion(settings.activePlans) === selectionVersion({ ...settings.activePlans, ...patch })) {
      setNotice('This income choice is already saved.');
      return;
    }
    locked.current = true;
    setSaving(true); setNotice('');
    try {
      await saveHouseholdInclusion({ expected: settings.activePlans ?? {}, patch,
        uid: finance.scope.kind === 'account' ? finance.scope.uid : undefined,
        isCurrentScope: () => mounted.current && finance.isCurrentScope(), updateSettings });
      // Keep the latch until the updated selection remounts this editor. A cloud
      // acknowledgement can precede the new snapshot; a second click is stale.
      if (mounted.current && finance.isCurrentScope()) setNotice('Saved. Waiting for the household to refresh…');
    } catch (error) {
      if (mounted.current && finance.isCurrentScope()) {
        locked.current = false; setSaving(false);
        setNotice(error instanceof Error ? error.message : 'Could not change the household. Please retry.');
      }
    }
  }
  if (!pending.length && !review.length && !selected.incomeProvenance.length && !hasClaims) return null;
  const href = (plan: Plan) => plan.planType === 'inheritance' ? '/' : planHref(plannerPaths[plan.planType], '', plan.id);
  return <section className="min-w-0 rounded-sm border border-white/15 bg-card p-5">
    {notice && <p role="status" className="mb-2 text-sm text-amber-200">{notice}</p>}
    {pending.length > 0 && <>
      <h2 className="font-display text-lg">Saved outside this household</h2>
      <p className="text-sm text-zinc-400">Choose what each job covers. Keep alternatives separate.</p>
      {pending.map(({ plan, label, patch }) => <div key={plan.id} className="mt-3 flex flex-wrap items-start justify-between gap-2">
        <Link className="text-sm text-deco-gold hover:underline" href={href(plan)}>{plan.planName}</Link>
        {plan.planType === 'income' && !plan.details.householdEstimate
          ? <IncomeInclusionChoice plan={plan} sources={selected.incomeSources} active={settings.activePlans ?? {}}
            disabled={!writable || saving} onInclude={save}/>
          : <Button variant="outline" size="sm" disabled={!writable || saving}
            onClick={() => save(plan.planType === 'income' ? { ...patch, incomeReplacements: [] } : patch)}>{label}</Button>}
      </div>)}
    </>}
    {(review.length > 0 || selected.incomeProvenance.length > 0 || hasClaims) && <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-deco-gold">Income sources and replacements</summary>
      {selected.incomeProvenance.map((row, index) => <p key={row.entityId + ':' + index} className="mt-2 text-xs text-zinc-400">{row.text}</p>)}
      {hasClaims && <div className="mt-2 text-xs text-zinc-400">
        <p>Clearing choices keeps the selected sources and asks you to confirm any overlapping coverage again.</p>
        <button type="button" className="mt-1 text-deco-gold hover:underline disabled:opacity-50"
          disabled={!writable || saving} onClick={() => save({ incomeReplacements: [] })}>Clear replacement choices</button>
      </div>}
      {review.map(plan => <div key={plan.id} className="mt-3">
        <p className="mb-1 text-xs text-zinc-400">{plan.planName}</p>
        <IncomeInclusionChoice plan={plan} sources={selected.incomeSources} active={settings.activePlans ?? {}}
          disabled={!writable || saving} onInclude={save}/>
      </div>)}
    </details>}
  </section>;
}
