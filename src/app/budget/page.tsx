"use client";

import { Suspense } from 'react';
import BudgetPlanner from '@/components/BudgetPlanner';
import { PlannerRoute } from '@/components/PlannerRoute';

function BudgetContent() {
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PlannerRoute planType="budget">
        {(planId, editorKey) => <BudgetPlanner key={editorKey} planId={planId} />}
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
