"use client";

import Link from 'next/link';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { QuickStart } from '@/components/QuickStart';
import { canStart } from '@/lib/startingPoint';
import { useSettings } from '@/contexts/SettingsContext';
import { Plus, GraduationCap, DollarSign, PiggyBank, Home as HomeIcon, Calculator, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PlanPreview from '@/components/PlanPreview';
import type { Plan } from '@/types/chart';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { plannerPaths } from '@/hooks/usePlanNavigation';
import { usePlans } from '@/contexts/PlansContext';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const newPlanLinks = [
  { type: 'college', label: 'College (529)', accessibleLabel: 'New College Plan', question: 'Plan for education costs', icon: GraduationCap },
  { type: 'income', label: 'Income Planner', accessibleLabel: 'New Income Plan', question: 'What could my current savings provide?', icon: DollarSign },
  { type: 'savings', label: 'Savings Planner', accessibleLabel: 'New Savings Plan', question: 'How much do I need to save?', icon: PiggyBank },
  { type: 'house', label: 'Real Estate', accessibleLabel: 'New House Plan', question: 'Plan for a home', icon: HomeIcon },
  { type: 'budget', label: 'Budget Planner', accessibleLabel: 'New Budget Plan', question: 'Plan monthly spending', icon: Calculator },
  { type: 'rebalance', label: 'Portfolio', accessibleLabel: 'New Portfolio', question: 'Review investment details', icon: Target },
] as const;

export default function Home() {
  const finance = useFinanceScope();
  const { plans, loading, error, isDemoMode, toggleDemoMode, guestStart } = usePlans();
  const { settings, loading: settingsLoading, error: settingsError } = useSettings();
  const start = !loading && !settingsLoading && !isDemoMode && !error && !settingsError && settings && canStart(plans, settings);
  const { deletePlan, error: deleteError } = usePlanManagement<Plan>();

  const handleDelete = async (planId: string) => {
    try {
      await deletePlan(planId);
    } catch (err) {
      console.error('Failed to delete plan:', err);
    }
  };

  return (
    <main className="min-w-0 pb-8" data-version="1.1.3">
      {start && settings && <QuickStart finance={finance} settings={settings}/>}
      {guestStart && <Link href="/dashboard" className="mb-4 block text-deco-gold underline">Open or edit your tab preview</Link>}
      <div className="mb-6 space-y-4">
        {start ? <h2 className="text-xl font-display">Or open a planner directly</h2> :
          <h1 className="text-3xl font-display font-semibold text-foreground">My Plans</h1>}
        <details open={start || plans.length === 0} className="rounded-sm border bg-card p-3">
          <summary className="min-h-11 cursor-pointer rounded-sm py-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            <Plus aria-hidden="true" className="mx-2 inline h-4 w-4" />New plan
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {newPlanLinks.map(({ type, label, accessibleLabel, question, icon: Icon }) => (
              <Link key={type} href={`${plannerPaths[type]}?plan=new`} aria-label={accessibleLabel} aria-describedby={`new-${type}-question`}
                className="flex min-h-11 items-start gap-3 rounded-sm border p-3 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words"><span className="block font-medium">{label}</span><span id={`new-${type}-question`} className="text-muted-foreground">{question}</span></span>
              </Link>
            ))}
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          {!isDemoMode && <Button variant="ghost" className="min-h-11 h-auto whitespace-normal" onClick={() => toggleDemoMode(true)}>Explore sample plans</Button>}
          <Button variant="ghost" className="min-h-11 h-auto whitespace-normal" asChild><Link href="/onboarding">Optional Setup</Link></Button>
          <Button variant="ghost" className="min-h-11 h-auto whitespace-normal" asChild><Link href="/dashboard">Master Dashboard</Link></Button>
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
            <PlanPreview key={plan.id} plan={plan} onDelete={isDemoMode || guestStart ? undefined : handleDelete} />
          ))}
        </div>
      ) : !error && !start && (
        <Card>
          <CardHeader>
            <CardTitle>No plans yet</CardTitle>
            <CardDescription>Choose a planner to start your first plan.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </main>
  );
}
