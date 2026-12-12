"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import IncomePlanner from '@/components/IncomePlanner';
import { PlannerRoute } from '@/components/PlannerRoute';

function readNumber(value: string | null) {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function IncomeContent() {
  const searchParams = useSearchParams();
  const balance = readNumber(searchParams.get('balance'));
  const returnRate = readNumber(searchParams.get('returnRate'));
  return (
    <PlannerRoute planType="income">
      {(planId, editorKey) => <IncomePlanner key={editorKey} planId={planId} initialBalance={balance} initialReturnRate={returnRate} />}
    </PlannerRoute>
  );
}

export default function IncomePage() {
  return (
    <Suspense fallback={<div role="status">Loading plans…</div>}>
      <IncomeContent />
    </Suspense>
  );
}
