import { type SetStateAction, useRef, useState } from 'react';
import type { Plan } from '@/types/chart';
import { usePlanEditorNavigation } from '@/hooks/usePlanEditorNavigation';

export function usePlanDraft<T extends Plan>(initialPlan: () => T, planId: string | null | undefined, hasTransientChanges = false) {
  const [plan, updatePlan] = useState(initialPlan);
  const [lastSaved, setLastSaved] = useState(plan);
  const current = useRef(plan);
  const isDraftDirty = plan !== lastSaved;
  const { navigate, openSavedPlan } = usePlanEditorNavigation(isDraftDirty || hasTransientChanges);

  function setPlan(update: SetStateAction<T>) {
    const next = typeof update === 'function' ? update(current.current) : update;
    current.current = next;
    updatePlan(next);
  }

  function completeSave(submitted: T, saved: T) {
    const stillEditingSubmittedDraft = submitted === current.current;
    setLastSaved(saved);
    // Edits made during a save belong to the newly assigned ID and stay dirty.
    setPlan(stillEditingSubmittedDraft ? saved : {
      ...current.current,
      id: saved.id,
      lastUpdated: saved.lastUpdated,
    });
    if (stillEditingSubmittedDraft && !planId) openSavedPlan(saved);
    return stillEditingSubmittedDraft;
  }

  return { plan, setPlan, isDraftDirty, completeSave, navigate, openSavedPlan };
}
