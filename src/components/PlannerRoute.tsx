'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { type EditorPlanType, usePlanNavigation } from '@/hooks/usePlanNavigation';
import { Button } from '@/components/ui/button';

export function PlannerRoute({ planType, children }: {
  planType: EditorPlanType;
  children: (planId: string | null, editorKey: string) => ReactNode;
}) {
  const route = usePlanNavigation(planType);
  if (route.status === 'ready') return children(route.planId, route.editorKey);
  if (route.status === 'loading' || route.status === 'default') return <div role="status">Loading plans…</div>;

  return (
    <section className="space-y-4 rounded-sm border border-deco-gold/30 bg-card p-6">
      <h1 role="alert" className="font-display text-lg text-deco-gold">{route.message}</h1>
      <div className="flex flex-wrap gap-3">
        <Button asChild><Link href={route.newPlanHref}>Start a new plan</Link></Button>
        <Button asChild variant="outline"><Link href="/">My Plans</Link></Button>
      </div>
    </section>
  );
}
