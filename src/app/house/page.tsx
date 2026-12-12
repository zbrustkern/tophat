"use client";

import { Suspense } from 'react';
import HousePlanner from '@/components/HousePlanner';
import { PlannerRoute } from '@/components/PlannerRoute';

function HouseContent() {
  return (
    <div className="p-4 md:p-8 space-y-6">
      <PlannerRoute planType="house">
        {(planId, editorKey) => <HousePlanner key={editorKey} planId={planId} />}
      </PlannerRoute>
    </div>
  );
}

export default function HousePage() {
  return (
    <Suspense fallback={<div role="status">Loading plans…</div>}>
      <HouseContent />
    </Suspense>
  );
}
