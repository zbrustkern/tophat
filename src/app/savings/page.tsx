"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import SavingsPlanner from '@/components/SavingsPlanner';
import { PlannerRoute } from '@/components/PlannerRoute';

function readNumber(value: string | null) {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function SavingsContent() {
  const searchParams = useSearchParams();
  const balance = readNumber(searchParams.get('balance'));
  const returnRate = readNumber(searchParams.get('returnRate'));
  return (
    <PlannerRoute planType="savings">
      {(planId, editorKey) => <SavingsPlanner key={editorKey} planId={planId} initialBalance={balance} initialReturnRate={returnRate} />}
    </PlannerRoute>
  );
}

export default function SavingsPage() {
  return (
    <Suspense fallback={<div role="status">Loading plans…</div>}>
      <SavingsContent />
    </Suspense>
  );
}
