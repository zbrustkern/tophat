import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePlans } from '@/contexts/PlansContext';
import { useFinanceScope } from '@/contexts/FinanceScope';
import type { Plan, PlanType } from '@/types/chart';

export const plannerPaths = {
  income: '/income',
  savings: '/savings',
  college: '/college',
  house: '/house',
  budget: '/budget',
  rebalance: '/tactical-allocation',
} as const satisfies Partial<Record<PlanType, string>>;

export type EditorPlanType = keyof typeof plannerPaths;
const draftKey = 'draftId';

export function planLocationIdentity(pathname: string, query: string) {
  const params = new URLSearchParams(query);
  const id = params.get('plan');
  return JSON.stringify([pathname, id, id === 'new' ? params.get(draftKey) : null]);
}

export function planHref(basePath: string, query: string, id: string, restartDraft = false) {
  const params = new URLSearchParams(query);
  params.set('plan', id);
  if (restartDraft) {
    const revision = Number(params.get(draftKey));
    params.set(draftKey, String(Number.isSafeInteger(revision + 1) ? revision + 1 : 1));
  } else {
    params.delete(draftKey);
  }
  return `${basePath}?${params.toString()}`;
}

export function resolvePlanRoute(planType: EditorPlanType, rawId: string | null, plans: Plan[], loading: boolean, error: string | null) {
  if (rawId === 'new') return { status: 'ready', planId: null } as const;

  if (rawId === null) {
    if (loading) return { status: 'loading' } as const;
    if (error) return { status: 'unavailable', message: error } as const;
    return { status: 'default', id: plans.find(plan => plan.planType === planType)?.id ?? 'new' } as const;
  }

  // A previously loaded plan can stay open if the listener later encounters an error.
  const plan = plans.find(plan => plan.id === rawId);
  if (plan?.planType === planType) return { status: 'ready', planId: plan.id } as const;
  if (loading) return { status: 'loading' } as const;
  if (error) return { status: 'unavailable', message: error } as const;
  if (plan) return { status: 'wrong-type', message: 'This saved plan belongs to a different planner.' } as const;
  return { status: 'missing', message: 'This saved plan could not be found.' } as const;
}

export function usePlanNavigation(planType: EditorPlanType) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { plans, loading, error } = usePlans();
  const { scope } = useFinanceScope();
  const rawId = searchParams.get('plan');
  const query = searchParams.toString();
  const path = plannerPaths[planType];
  const resolution = scope.key === 'loading'
    ? { status: 'loading' } as const
    : resolvePlanRoute(planType, rawId, plans, loading, error);
  const defaultId = resolution.status === 'default' ? resolution.id : null;

  useEffect(() => {
    if (defaultId) router.replace(`${planHref(path, query, defaultId)}${window.location.hash}`);
  }, [defaultId, path, query, router]);

  if (resolution.status !== 'ready') {
    return { ...resolution, newPlanHref: planHref(path, query, 'new') };
  }
  return {
    ...resolution,
    editorKey: JSON.stringify([scope.key, planType, resolution.planId, resolution.planId === null ? searchParams.get(draftKey) : null]),
  };
}
