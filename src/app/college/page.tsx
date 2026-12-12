"use client";

import { Suspense } from 'react';
import CollegePlanner from '@/components/CollegePlanner';
import { PlannerRoute } from '@/components/PlannerRoute';

function CollegeContent() {
  return (
    <PlannerRoute planType="college">
      {(planId, editorKey) => <CollegePlanner key={editorKey} planId={planId} />}
    </PlannerRoute>
  );
}

export default function CollegePage() {
  return (
    <Suspense fallback={<div role="status">Loading plans…</div>}>
      <CollegeContent />
    </Suspense>
  );
}
