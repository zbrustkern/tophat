"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import SavingsPlanner from '@/components/SavingsPlanner';
import { usePlans } from '@/contexts/PlansContext';
import { useSettings } from '@/contexts/SettingsContext';
import { selectHousehold } from '@/lib/householdSelection';
import { goalDraft } from '@/lib/dashboardPlans';
import { goals } from '@/lib/startingPoint';
import { PlannerRoute } from '@/components/PlannerRoute';

function readNumber(value: string | null) {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function SavingsContent() {
  const searchParams = useSearchParams();
  const { plans, loading } = usePlans();
  const { settings, loading: waiting } = useSettings();
  const goal = goals.find(g => g.key === searchParams.get('priority'));
  const fromDashboard = goal && searchParams.get('plan') === 'new' && !searchParams.has('draftId');
  if (fromDashboard && (loading || waiting)) return <p role="status">Loading plans…</p>;
  const pay = settings && selectHousehold(plans, settings.activePlans).income[0];
  const initialGoal = fromDashboard && pay && settings ? goalDraft(goal.key, pay, settings) : undefined;
  const balance = readNumber(searchParams.get('balance'));
  const returnRate = readNumber(searchParams.get('returnRate'));
  return (
    <PlannerRoute planType="savings">
      {(planId, editorKey) => <SavingsPlanner key={editorKey} planId={planId} initialGoal={initialGoal} initialBalance={balance} initialReturnRate={returnRate} />}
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
