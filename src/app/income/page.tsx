"use client";

import { usePlans } from '@/contexts/PlansContext';
import { useSettings } from '@/contexts/SettingsContext';
import { selectHousehold } from '@/lib/householdSelection';
import { jobDraft } from '@/lib/dashboardPlans';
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
  const { plans, loading } = usePlans();
  const { settings, loading: waiting } = useSettings();
  const refine = searchParams.get('from') === 'dashboard' && searchParams.get('plan') === 'new' && !searchParams.has('draftId');
  if (refine && (loading || waiting)) return <p role="status">Loading income…</p>;
  const estimate = refine && settings && selectHousehold(plans, settings.activePlans).income.find(p => p.details.householdEstimate);
  const balance = readNumber(searchParams.get('balance'));
  const returnRate = readNumber(searchParams.get('returnRate'));
  return (
    <PlannerRoute planType="income">
      {(planId, editorKey) => <IncomePlanner key={editorKey} planId={planId} initialJob={estimate ? jobDraft(estimate) : undefined} initialBalance={balance} initialReturnRate={returnRate} />}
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
