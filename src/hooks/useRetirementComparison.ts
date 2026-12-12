import { useState, type SetStateAction } from 'react';
import { usePlanDraft } from '@/hooks/usePlanDraft';
import type { GlobalSettings, IncomePlan, Plan, SavingsPlan } from '@/types/chart';

type RetirementPlan = IncomePlan | SavingsPlan;

interface Comparison<T> {
  starting: T;
  whatIf: T;
  settings: GlobalSettings | null;
  plans: Plan[];
  year: number;
}

export function useRetirementComparison<T extends RetirementPlan>(initialPlan: () => T, planId: string | null) {
  const [comparison, setComparison] = useState<Comparison<T> | null>(null);
  const draft = usePlanDraft(initialPlan, planId, comparison !== null);

  function editPlan(update: SetStateAction<T>) {
    if (!comparison) {
      draft.setPlan(update);
      return;
    }
    setComparison(current => current && {
      ...current,
      whatIf: typeof update === 'function' ? update(current.whatIf) : update,
    });
  }

  function beginComparison(settings: GlobalSettings | null, plans: Plan[]) {
    setComparison({
      starting: draft.plan,
      whatIf: draft.plan,
      settings,
      plans,
      year: new Date().getFullYear(),
    });
  }

  function resetComparison() {
    setComparison(current => current && { ...current, whatIf: current.starting });
  }

  function exitComparison() {
    if (comparison?.starting !== comparison?.whatIf && !window.confirm('End this comparison and discard your unsaved experiment?')) return;
    setComparison(null);
  }

  async function saveVariant(save: (plan: T) => Promise<T>) {
    if (!comparison) return;
    const { starting, whatIf } = comparison;
    const name = whatIf.planName.trim();
    const saved = await save({
      ...whatIf,
      id: 'new',
      planName: name && name !== starting.planName ? name : `${starting.planName} – What if`,
      membership: 'variant',
      sourcePlanId: starting.sourcePlanId ?? (starting.id === 'new' ? undefined : starting.id),
    });
    draft.openSavedPlan(saved);
  }

  return {
    plan: comparison?.whatIf ?? draft.plan,
    basePlan: draft.plan,
    comparison,
    editPlan,
    beginComparison,
    resetComparison,
    exitComparison,
    saveVariant,
    completeSave: draft.completeSave,
  };
}
