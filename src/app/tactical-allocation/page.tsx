"use client";

import { Suspense } from 'react';
import DeploymentDashboard from '@/components/DeploymentDashboard';
import { PlannerRoute } from '@/components/PlannerRoute';

function TacticalAllocationContent() {
  return (
    <PlannerRoute planType="rebalance">
      {(planId, editorKey) => <DeploymentDashboard key={editorKey} planId={planId} />}
    </PlannerRoute>
  );
}

export default function TacticalAllocationPage() {
  return (
    <Suspense fallback={<div role="status">Loading plans…</div>}>
      <TacticalAllocationContent />
    </Suspense>
  );
}
