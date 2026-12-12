"use client";

import Link from 'next/link';
import { PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PlanPreview from '@/components/PlanPreview';
import type { Plan } from '@/types/chart';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { plannerPaths } from '@/hooks/usePlanNavigation';
import { usePlans } from '@/contexts/PlansContext';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const newPlanLinks = [
  { type: 'college', label: 'New College Plan' },
  { type: 'income', label: 'New Income Plan' },
  { type: 'savings', label: 'New Savings Plan' },
  { type: 'house', label: 'New House Plan' },
  { type: 'budget', label: 'New Budget Plan' },
  { type: 'rebalance', label: 'New Portfolio' },
] as const;

export default function Home() {
  const { plans, loading, error, isDemoMode, toggleDemoMode } = usePlans();
  const { deletePlan, error: deleteError } = usePlanManagement<Plan>();

  const handleDelete = async (planId: string) => {
    try {
      await deletePlan(planId);
    } catch (err) {
      console.error('Failed to delete plan:', err);
    }
  };

  return (
    <main className="bg-deco-pattern min-h-screen pb-12" data-version="1.1.3">
      <div className="mb-6 space-y-4">
        <h1 className="text-2xl font-display uppercase tracking-widest text-deco-gold">Your Financial Plans</h1>
        <div className="flex flex-col flex-wrap gap-2 sm:flex-row">
          {newPlanLinks.map(({ type, label }) => (
            <Button key={type} variant={type === 'college' ? 'default' : 'outline'} asChild>
              <Link href={`${plannerPaths[type]}?plan=new`}>
                <PlusCircle className="mr-2 h-4 w-4" />
                {label}
              </Link>
            </Button>
          ))}
          {!isDemoMode && <Button variant="outline" onClick={() => toggleDemoMode(true)}>Explore sample plans</Button>}
          <Button variant="outline" asChild><Link href="/onboarding">Optional Setup</Link></Button>
          <Button variant="outline" asChild><Link href="/dashboard">Master Dashboard</Link></Button>
        </div>
      </div>

      {deleteError && <p role="alert">{deleteError}</p>}
      {error && (
        <Card role="alert" className="mb-6 border-rose-400/40">
          <CardHeader>
            <CardTitle>Plans could not be loaded</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {loading ? (
        <Card role="status">
          <CardHeader><CardTitle>Loading plans…</CardTitle></CardHeader>
        </Card>
      ) : plans.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {plans.map(plan => (
            <PlanPreview key={plan.id} plan={plan} onDelete={isDemoMode ? undefined : handleDelete} />
          ))}
        </div>
      ) : !error && (
        <Card>
          <CardHeader>
            <CardTitle>No Plans Yet</CardTitle>
            <CardDescription>Choose a planner to start your first plan.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </main>
  );
}
