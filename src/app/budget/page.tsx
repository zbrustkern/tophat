"use client";

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import BudgetPlanner from '@/components/BudgetPlanner';
import { PlannerRoute } from '@/components/PlannerRoute';

function BudgetContent() {
  const params = useSearchParams();
  const linked = params.get('from') === 'dashboard' && params.get('plan') === 'new' && !params.has('draftId');
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PlannerRoute planType="budget">
        {(planId, editorKey) => <BudgetPlanner key={editorKey} planId={planId} initialBudget={linked ? {
          id: 'new', planType: 'budget', planName: 'Household budget', lastUpdated: new Date(),
          details: { useGlobalSettings: true, lineItems: [] }
        } : undefined} />}
      </PlannerRoute>
    </div>
  );
}

export default function BudgetPage() {
  return (
    <Suspense fallback={<div role="status">Loading plans…</div>}>
      <BudgetContent />
    </Suspense>
  );
}
