'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useWizardGenerator } from '@/hooks/useWizardGenerator';
import { useWizard } from './WizardProvider';
import type { Plan } from '@/types/chart';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
function describe(plan: Plan) {
  switch (plan.planType) {
    case 'income': return `${money.format(plan.details.income)}/year · ${Number((plan.details.saveRate * 100).toFixed(2))}% saving`;
    case 'college': return `${money.format(plan.details.targetAmount)} in enrollment-year dollars · ${plan.details.collegeAge - plan.details.childAge} years`;
    case 'savings': return plan.details.goalType === 'income_stream'
      ? `${money.format(plan.details.desiredIncome ?? 0)}/year in retirement`
      : `${money.format(plan.details.targetAmount ?? 0)} in ${plan.details.timelineYears} years`;
    case 'budget': return money.format(plan.details.lineItems.reduce((sum, item) => sum + item.monthlyAmount, 0)) + '/month';
    case 'rebalance': return money.format(plan.details.initialPrincipal) + ' opening balance';
    default: return plan.planType;
  }
}

export default function Step7Processing() {
  const { plans, error, canSave, generateAndSave } = useWizardGenerator();
  const { prevStep } = useWizard();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function save() {
    setBusy(true);
    setFailure('');
    try {
      await generateAndSave();
      router.push('/');
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'Could not save. Your inputs are available to retry.');
      setBusy(false);
    }
  }
  return <section className="mx-auto max-w-xl space-y-5 rounded-sm border border-deco-gold/30 bg-card p-6 shadow-xl">
    <h1 className="font-display text-3xl text-deco-gold">Review your plans</h1>
    <p className="text-sm text-muted-foreground">These plans start independently. You can choose which ones to include in household settings.</p>
    <ul className="divide-y divide-white/10">
      {plans.map(plan => <li key={plan.id} className="py-3">
        <p className="font-semibold">{plan.planName}</p><p className="text-sm text-muted-foreground">{describe(plan)}</p>
      </li>)}
    </ul>
    {(error || failure) && <p role="alert" className="text-sm text-amber-300">{error || failure}</p>}
    {!canSave && <p className="text-sm text-muted-foreground">Preview your inputs here. Saving requires a signed-in account with household settings available.</p>}
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={prevStep} disabled={busy}>Back to inputs</Button>
      {canSave && <Button onClick={save} disabled={busy || !!error}>{busy ? 'Saving…' : 'Save plans to library'}</Button>}
      <Button asChild variant="link"><Link href="/">Open My Plans</Link></Button>
    </div>
  </section>;
}
