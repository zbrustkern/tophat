'use client';

import { useId } from 'react';
import { useRouter } from 'next/navigation';
import { usePlans } from '@/contexts/PlansContext';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { planHref } from '@/hooks/usePlanNavigation';
import { confirmPlanNavigation } from '@/hooks/usePlanEditorNavigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';

interface PlanSelectorProps {
  planType: string;
  currentPlanId: string | null;
  basePath: string;
}

export function PlanSelector({ planType, currentPlanId, basePath }: PlanSelectorProps) {
  const router = useRouter();
  const { plans, loading, error } = usePlans();
  const { scope } = useFinanceScope();
  const helpId = useId();
  const typePlans = plans.filter(p => p.planType === planType);
  const isDraft = !currentPlanId || currentPlanId === 'new';
  const selectedPlan = typePlans.find(plan => plan.id === currentPlanId);
  const scopeLabel = scope.kind === 'demo' ? 'Demo · Temporary edits' : scope.kind === 'guest'
    ? 'Guest · Tab only' : scope.kind === 'loading' ? 'Loading profile…' : 'Your account';

  function selectPlan(id: string) {
    if (id !== 'new' && id === currentPlanId) return;
    if (!confirmPlanNavigation()) return;
    const { search, hash } = window.location;
    const restartDraft = id === 'new' && new URLSearchParams(search).get('plan') === 'new';
    router.push(`${planHref(basePath, search, id, restartDraft)}${hash}`);
  }

  return (
    <div className="plan-switcher mb-3 min-w-0 space-y-1">
      <div className="flex min-w-0 items-start gap-2">
        <Select value={isDraft ? 'new' : currentPlanId!} onValueChange={selectPlan} disabled={loading || !!error || typePlans.length === 0}>
          <SelectTrigger aria-label="Current plan" aria-describedby={helpId}
            className="h-auto min-h-11 min-w-0 flex-1 gap-2 bg-secondary text-left text-sm text-foreground [&>span]:min-w-0 [&>span]:line-clamp-none [&>span]:whitespace-normal [&>span]:break-words [&>svg]:shrink-0">
            <SelectValue placeholder="Select a plan…">
              {loading ? 'Loading plans…' : error ? 'Plans unavailable' : isDraft ? 'Unsaved draft' : selectedPlan?.planName ?? 'Plan unavailable'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)] bg-popover text-popover-foreground motion-reduce:animate-none">
            {isDraft && <SelectItem value="new" disabled className="min-h-11">Unsaved draft</SelectItem>}
            {typePlans.map(plan => (
              <SelectItem key={plan.id} value={plan.id} className="min-h-11 whitespace-normal break-words [&>span]:min-w-0">
                {plan.planName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => selectPlan('new')}
          disabled={loading || scope.kind === 'loading'} className="h-auto min-h-11 shrink-0 px-2 text-sm">
          <Plus aria-hidden="true" className="mr-1 h-4 w-4" />New Plan
        </Button>
      </div>
      <p id={helpId} className="text-sm text-muted-foreground">
        {scopeLabel}. Switching asks before discarding edits.
      </p>
    </div>
  );
}
