'use client';

import { useState } from 'react';
import { usePlanDraft } from '@/hooks/usePlanDraft';
import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from '@/contexts/PlansContext';
import { useSettings } from '@/contexts/SettingsContext';
import type { BudgetPlan, BudgetLineItem } from '@/types/chart';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import { Button } from '@/components/ui/button';
import { MoneyInput, moneyFormatter } from '@/components/MoneyInput';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PlanNameField } from '@/components/PlanFormElements';
import { PlanSelector } from '@/components/PlanSelector';
import { Plus, Trash2 } from 'lucide-react';

const categories = ['housing', 'utilities', 'childcare', 'insurance', 'groceries', 'gas', 'dining', 'travel', 'wholesale', 'other'];
const dollars = moneyFormatter;
const panel = 'min-w-0 rounded-sm border border-deco-gold/25 bg-card p-4 sm:p-5';
const selectStyle = 'min-h-11 w-full rounded-sm border border-input bg-secondary px-2 text-sm';
const defaultPlan: BudgetPlan = {
  id: 'new', planName: 'Household Budget', planType: 'budget', lastUpdated: new Date(),
  details: { useGlobalSettings: false, includeHousing: false, lineItems: [] }
};

export default function BudgetPlanner({ planId, initialBudget }: { planId?: string | null; initialBudget?: BudgetPlan }) {
  const { user } = useAuth();
  const { plans, isDemoMode } = usePlans();
  const { settings } = useSettings();
  const { plan, setPlan, isDraftDirty, completeSave, navigate } = usePlanDraft<BudgetPlan>(() => {
    const existing = plans.find(p => p.id === planId && p.planType === 'budget');
    if (existing?.planType === 'budget') return existing;
    if ((!planId || planId === 'new') && initialBudget) return { ...initialBudget, id: 'new' };
    return defaultPlan;
  }, planId);
  const { loading, error, savePlan } = usePlanManagement<BudgetPlan>();
  const [view, setView] = useState('All');
  const { calculateBudgetData } = useBudgetCalculations();
  const data = calculateBudgetData(plan, settings, plans, view);
  const { waterfall } = data;
  const items = plan.details.lineItems ?? [];
  const estimate = items.find(row => row.id === 'monthly-estimate');
  const localMode = plan.details.useGlobalSettings === false;
  const canSave = !!user && !isDemoMode;
  const stored = plans.find((p): p is BudgetPlan => p.id === planId && p.planType === 'budget');
  const clearedStoredPay = localMode && plan.details.monthlyTakeHome === undefined && stored?.details.monthlyTakeHome !== undefined;
  const hasInvalid = items.some(row => !Number.isFinite(row.monthlyAmount) || row.monthlyAmount < 0) ||
    (data.manual && plan.details.monthlyTakeHome !== undefined && (!Number.isFinite(plan.details.monthlyTakeHome) || plan.details.monthlyTakeHome < 0));
  function patch(details: Partial<BudgetPlan['details']>) {
    setPlan(p => ({ ...p, details: { ...p.details, ...details } }));
  }
  function update(id: string, change: Partial<BudgetLineItem>) {
    patch({ lineItems: items.map(item => item.id === id ? { ...item, ...change } : item) });
  }
  function referencePayroll(id: string, transferId: string) {
    const transfer = data.transfers.transfers.find(source => source.id === transferId);
    patch({ lineItems: items.map(item => {
      if (item.id !== id) return item;
      const independent = { ...item };
      delete independent.payrollTransferId;
      return transfer ? { ...independent, payrollTransferId: transfer.id,
        monthlyAmount: transfer.monthlyAmount ?? item.monthlyAmount, payorId: transfer.payorId } : independent;
    }) });
  }
  function remove(id: string) { patch({ lineItems: items.filter(item => item.id !== id) }); }
  function add() {
    patch({ lineItems: [...items, { id: globalThis.crypto.randomUUID?.() ?? Math.random().toString(36).slice(2), payorId: view === 'All' ? 'Joint' : view, bill: '', category: '', company: '', monthlyAmount: 0 }] });
  }
  async function save() {
    if (!canSave || hasInvalid || clearedStoredPay) return;
    try { completeSave(plan, await savePlan(plan)); }
    catch { /* The save hook exposes an inline error while preserving the editable draft. */ }
  }
  const monthly = (annual: number) => dollars.format(annual / 12);
  const balance = data.incomeKnown && !hasInvalid ? monthly(waterfall.netCashFlow) : '—';

  return <main className="mx-auto max-w-6xl space-y-4 pb-8">
    <PlanSelector planType="budget" currentPlanId={planId ?? null} basePath="/budget" />
    <header className="border-b border-deco-gold/30 pb-4">
      <h1 className="font-display text-3xl font-semibold text-foreground">Monthly Budget</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter take-home pay and recurring bills to see how much you have left each month.</p>
    </header>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)]">
      <section className={panel}>
        <h2 className="mb-3 font-display text-xl">Take-home pay</h2>
        {localMode && <div className="mb-3 grid gap-1.5">
          <Label htmlFor="monthly-pay">Monthly take-home pay after payroll deductions ($)</Label>
          <MoneyInput id="monthly-pay" type="number" min="0" step="0.01" placeholder="0.00" value={plan.details.monthlyTakeHome ?? ''}
            onChange={e => patch({ monthlyTakeHome: e.target.value === '' ? undefined : e.target.valueAsNumber })} />
        </div>}
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!localMode} onChange={e => patch({ useGlobalSettings: e.target.checked })} />Use household income
        </label>
        <p className="mt-2 text-xs text-muted-foreground">{data.incomeSource}</p>
        <hr className="my-5 border-white/10" />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl">Monthly bills</h2>
          <Button variant="outline" size="sm" onClick={add}><Plus className="mr-1 h-4 w-4" />Add expense</Button>
        </div>
        {!items.length && <p className="text-sm text-muted-foreground">Add a bill with its name and monthly amount.</p>}
        {items.map((item, index) => <div key={item.id} className="space-y-2 border-b border-white/10 py-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(120px,.8fr)_auto]">
            <label className="col-span-2 min-w-0 text-sm sm:col-span-1">Bill / expense
              <Input aria-label={`Bill ${index + 1} name`} className="mt-1" value={item.bill ?? ''} placeholder="e.g. Groceries"
                onChange={e => update(item.id, { bill: e.target.value })} /></label>
            <label className="min-w-0 text-sm">Amount ($/mo)
              <MoneyInput aria-label={`Bill ${index + 1} monthly amount`} className="mt-1" type="number" min="0" step=".01"
                value={item.monthlyAmount} placeholder="0.00" onChange={e => update(item.id, { monthlyAmount: e.target.value === '' ? NaN : Number(e.target.value) })} /></label>
            <Button variant="ghost" size="icon" aria-label={`Remove ${item.bill || 'bill ' + (index + 1)}`} onClick={() => remove(item.id)}>
              <Trash2 className="h-4 w-4" /></Button>
          </div>
          {item === estimate && <p className="text-xs text-muted-foreground">Itemized bills replace this estimate dollar for dollar.
            Remaining estimate {dollars.format(data.estimateRemainder)}. Remove the estimate to use itemized bills only.</p>}
          {(item !== estimate || item.payrollTransferId) && <div className="space-y-2 text-sm">
            <label className="block">Payroll reference
              <select aria-label={`Bill ${index + 1} payroll reference`} aria-describedby={`payroll-help-${index}`}
                className="mt-1 min-h-11 w-full min-w-0 rounded-sm border border-input bg-secondary px-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                value={item.payrollTransferId ?? ''} onChange={e => referencePayroll(item.id, e.target.value)}>
                <option value="">Separate bill or transfer · subtract from take-home</option>
                {item.payrollTransferId && !data.transfers.transfers.some(source => source.id === item.payrollTransferId) &&
                  <option value={item.payrollTransferId}>Unavailable payroll reference</option>}
                {data.transfers.transfers.map(source => <option key={source.planId} value={source.id}
                  disabled={source.monthlyAmount === null || data.transfers.transfers.filter(other => other.id === source.id).length > 1}>
                  {source.name} · {source.payorId} · Employee saving {source.monthlyAmount === null ? 'unavailable' : dollars.format(source.monthlyAmount) + '/mo'}
                </option>)}
              </select>
            </label>
            <p id={`payroll-help-${index}`} className="text-muted-foreground">
              {data.transfers.rows[index].status === 'attribution'
                ? 'Attribution only · Already deducted from take-home pay. Excluded from bills and card spending.'
                : 'Choose a payroll source only if this is the same employee contribution already deducted from your take-home pay. Equal amounts can be separate transfers.'}
            </p>
            {data.transfers.rows[index].status === 'unresolved' && <p role="status" className="text-amber-300">{data.transfers.rows[index].issue}</p>}
            {data.transfers.rows[index].status === 'unresolved' && item !== estimate &&
              data.transfers.rows[index].transfer?.monthlyAmount != null && <Button variant="outline" size="sm"
                className="min-h-11" onClick={() => referencePayroll(item.id, item.payrollTransferId!)}>Use current employee contribution</Button>}
          </div>}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer py-1">{item.payorId || 'Joint'} · Bill details</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <label>Who pays?<select className={selectStyle} value={item.payorId || 'Joint'}
                onChange={e => update(item.id, { payorId: e.target.value })}>{data.payors.map(p => <option key={p}>{p}</option>)}</select></label>
              <label>Category<select className={selectStyle} value={item.category ?? ''} onChange={e => update(item.id, { category: e.target.value })}>
                <option value="">Unassigned</option>{item.category && !categories.includes(item.category) && <option>{item.category}</option>}
                {categories.map(cat => <option key={cat} value={cat}>{cat[0].toUpperCase() + cat.slice(1)}</option>)}</select></label>
              <label>Company<Input value={item.company ?? ''} onChange={e => update(item.id, { company: e.target.value })} /></label>
            </div>
          </details>
        </div>)}
        {(data.hasHome || plan.details.includeHousing) && <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={data.includeHousing} onChange={e => patch({ includeHousing: e.target.checked })} />Include selected home costs</label>}
        {data.injectedLineItems.map(row => <p key={row.id} className="mt-2 text-xs text-muted-foreground">
          {row.company} · Linked housing {dollars.format(row.monthlyAmount)}/mo in this view</p>)}
      </section>
      <section className={panel} aria-label="Monthly result">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl">Monthly result</h2>
          <select aria-label="Cash flow view" value={view} onChange={e => setView(e.target.value)} className="rounded-sm border px-2 py-1 text-xs">
            <option value="All">Household / All</option>{data.payors.map(p => <option key={p} value={p}>{p} only</option>)}</select>
        </div>
        <p className="mt-5 text-sm">{waterfall.netCashFlow < 0 && data.incomeKnown ? 'Monthly shortfall' : 'Left after bills'}</p>
        <output aria-label="Monthly balance" className={`block break-words py-1 font-display text-4xl font-semibold ${waterfall.netCashFlow < 0 && data.incomeKnown ? 'text-rose-300' : 'text-deco-gold'}`}>{balance}</output>
        {!data.transfers.resolved && <p className="mt-2 text-sm text-amber-300">Provisional result · Unresolved payroll references still count in bills. Review them before relying on the amount left.</p>}
        <dl className="mt-3 space-y-2 border-y border-white/10 py-3 text-sm">
          <div className="flex justify-between"><dt>Take-home pay</dt><dd>{data.incomeKnown ? monthly(waterfall.takeHome) : 'Unavailable'}</dd></div>
          <div className="flex justify-between"><dt>Monthly bills</dt><dd>{dollars.format(data.baseBills)}</dd></div>
          {data.bank > 0 && <div className="flex justify-between"><dt>Household commitments</dt><dd>{dollars.format(data.bank)}</dd></div>}
          {data.bridge > 0 && <p>Take-home includes a {dollars.format(data.bridge)} projected payroll reduction.</p>}
          {data.transfers.attributed.length > 0 && <div className="flex justify-between gap-2"><dt>Payroll attributed (already deducted)</dt><dd>{dollars.format(data.attributedPayrollMonthly)}/mo</dd></div>}
        </dl>
        {data.manual && items.some(item => item.payrollTransferId) && <p className="mt-3 text-sm text-muted-foreground">Observed take-home pay stays unchanged when modeled contributions change. The effect on your paycheck is unknown until you update observed pay or switch to household income.</p>}
        {view !== 'All' && view !== 'Joint' && <p className="mt-3 text-xs text-muted-foreground">This view includes an equal share of joint bills.</p>}
        {data.issues.map((issue, index) => <p key={`${index}-${issue}`} className="mt-3 text-sm text-amber-300">{issue}</p>)}
        {!data.manual && data.incomeKnown && <details className="mt-4 text-sm"><summary className="cursor-pointer text-deco-gold">Modeled payroll details</summary>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <dt>Gross pay</dt><dd>{monthly(waterfall.grossIncome)}</dd>
            <dt>Estimated taxes</dt><dd>{monthly(waterfall.taxes)}</dd>
            <dt>Pre-tax saving</dt><dd>{monthly(waterfall.preTaxSavings)}</dd>
            <dt>Post-tax saving</dt><dd>{monthly(waterfall.postTaxSavings)}</dd>
          </dl></details>}
      </section>
    </div>
    <section className={panel}>
      <PlanNameField value={plan.planName} onChange={e => setPlan({ ...plan, planName: e.target.value })} />
      {error && <p role="alert" className="mb-3 text-sm text-rose-300">{error}</p>}
      {clearedStoredPay && <p role="alert" className="mb-3 text-sm text-amber-300">Enter your replacement take-home pay, including zero, before saving.</p>}
      {hasInvalid && <p role="alert" className="mb-3 text-sm text-amber-300">Pay and bill amounts must be finite, nonnegative numbers.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>{!canSave ? isDemoMode ? 'Demo changes stay in this editor.' : 'Sign in to save this budget.' : isDraftDirty || plan.id === 'new' ? 'Unsaved budget' : 'Saved budget'}</p>
        {canSave && <Button onClick={save} disabled={loading || hasInvalid || clearedStoredPay || (!isDraftDirty && plan.id !== 'new')}>{loading ? 'Saving…' : 'Save Budget'}</Button>}
      </div>
    </section>
    {data.floatMetrics.eligibleFloatMonthlySpend > 0 && <details className={panel}>
      <summary className="cursor-pointer font-display text-base">Card spending and cash buffer</summary>
      <p className="my-3 text-sm text-muted-foreground">If {dollars.format(data.floatMetrics.eligibleFloatMonthlySpend)} of monthly bills can be paid by card and kept in savings for 30 days, a 5% annual yield would earn about {dollars.format(data.floatMetrics.annualFloatYield)} a year.</p>
      <Button variant="outline" size="sm" onClick={() => navigate('/wallet')}>Open Wallet</Button>
    </details>}
  </main>;
}
