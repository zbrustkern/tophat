"use client"

import { useRef, useState } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { HouseholdPolicyFields } from '@/components/ContributionPolicyFields';
import { contributionAccount, defaultHouseholdPolicy } from '@/lib/contributionContext';
import { policyIssue } from '@/lib/calculations/contribution';
import { clearIncomeReplacements } from '@/lib/incomeReconciliation';
import { selectHousehold } from '@/lib/householdSelection';
import { usePlans } from '@/contexts/PlansContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlobalSettings } from '@/types/chart';
import { calculateTaxes } from '@/lib/taxes/engine';
import { SUPPORTED_STATES, FilingStatus } from '@/lib/taxes/brackets';

export default function SettingsPage() {
  const { scope, isCurrentScope } = useFinanceScope();
  return <SettingsForm key={scope.key} isDemoMode={scope.kind === 'demo'} isCurrentScope={isCurrentScope} />;
}

function SettingsForm({ isDemoMode, isCurrentScope }: { isDemoMode: boolean; isCurrentScope: () => boolean }) {
  const { settings, loading, error, updateSettings } = useSettings();
  const { plans, guestStart, loading: plansLoading, error: planError } = usePlans();
  const [edits, setEdits] = useState<Partial<GlobalSettings>>({});
  const [notice, setNotice] = useState<{ text: string; saved?: boolean } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);
  const formData = settings ? { ...settings, ...edits } : null;
  const hasEdits = Object.keys(edits).length > 0;
  const referenced = (name: string) => name === 'Joint' || plansLoading || !!planError || plans.some(p =>
    (p.planType === 'income' && p.details.payorId === name) ||
    (p.planType === 'budget' && p.details.lineItems?.some(line => line.payorId === name)));

  const edit = (patch: Partial<GlobalSettings>) => {
    if (!isDemoMode && isCurrentScope()) {
      setNotice(null);
      setEdits(previous => ({ ...previous, ...patch }));
    }
  };

  const handleSave = async () => {
    if (!formData || !hasEdits || isDemoMode || !isCurrentScope() || saving.current) return;
    if (edits.householdPolicy && policyIssue(edits.householdPolicy)) {
      setNotice({ text: 'Check household investment targets before saving.' });
      return;
    }
    if (formData.payors.some(name => !name.trim()) || new Set(formData.payors).size !== formData.payors.length) {
      setNotice({ text: 'Each person needs a unique, nonempty name.' });
      return;
    }
    saving.current = true;
    setNotice(null);
    setIsSaving(true);
    try {
      await updateSettings(edits);
      if (!isCurrentScope()) return;
      setEdits(current => Object.fromEntries(Object.entries(current).filter(([key, value]) => (
        value !== edits[key as keyof GlobalSettings]
      ))));
      setNotice({ text: 'Settings saved.', saved: true });
    } catch (err) {
      if (isCurrentScope()) setNotice({ text: err instanceof Error ? err.message : 'Save failed. Please retry.' });
    } finally {
      saving.current = false;
      if (isCurrentScope()) setIsSaving(false);
    }
  };

  const handleUpdatePayor = (oldName: string, newName: string) => {
    if (!formData) return;
    edit({
      payors: formData.payors.map(p => p === oldName ? newName : p),
      incomes: formData.incomes.map(inc => inc.payorId === oldName ? { ...inc, payorId: newName } : inc),
    });
  };

  const handleUpdateIncome = (payorId: string, amount: number) => {
    if (!formData) return;
    const incomes = formData.incomes.some(inc => inc.payorId === payorId)
      ? formData.incomes.map(inc => inc.payorId === payorId ? { ...inc, amount } : inc)
      : [...formData.incomes, { payorId, amount }];
    edit({ incomes });
  };

  const handleAddPayor = () => {
    if (!formData) return;
    let index = 1;
    while (formData.payors.includes(`Person ${index}`)) index++;
    const newName = `Person ${index}`;
    edit({ payors: [...formData.payors, newName], incomes: [...formData.incomes, { payorId: newName, amount: 0 }] });
  };

  const handleRemovePayor = (payorName: string) => {
    if (!formData) return;
    edit({
      payors: formData.payors.filter(p => p !== payorName),
      incomes: formData.incomes.filter(inc => inc.payorId !== payorName),
    });
  };

  if (loading && !formData) {
    return (
      <main className="max-w-4xl mx-auto p-12 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 mx-auto border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="font-sans text-sm text-primary">Loading Settings...</p>
        </div>
      </main>
    );
  }

  if (!formData) {
    return (
      <main className="max-w-4xl mx-auto p-8 text-center space-y-4">
        <p className="text-muted-foreground text-sm">Unable to load settings configuration.</p>
        <Button onClick={() => window.location.reload()} variant="outline" className="border-primary/30 text-primary">
          Reload Settings
        </Button>
      </main>
    );
  }

  const selected = selectHousehold(plans, formData.activePlans, formData.goalShares);
  const available = plans.filter(p => p.membership !== 'variant');
  return (
    <main className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {notice && <p role="status">{notice.text}{notice.saved && hasEdits && " Newer edits are still unsaved."}</p>}
      {isDemoMode && <p>Demo settings are read-only.</p>}
      {error && (
        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-sm text-warning text-sm">
          {error}
        </div>
      )}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row justify-between sm:items-center border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-display font-semibold text-foreground">Global Settings</h1>
          <p className="text-muted-foreground text-sm font-light mt-1">
            Set your default financial assumptions here. These will be inherited by all your new plans,
            but you can override them on a per-plan basis.
          </p>
        </div>
        <Button onClick={handleSave} disabled={isSaving || isDemoMode || !hasEdits} className="bg-primary hover:bg-primary/90 text-primary-foreground font-sans text-sm font-semibold">
          {isSaving ? "Saving..." : "Save Settings"}
        </Button>
      </div>

      <fieldset disabled={isDemoMode} className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2" aria-label="Financial settings">
        {/* Application Mode */}
        <Card className="md:col-span-2 bg-card border border-border rounded-sm">
          <CardHeader className="pb-3 border-b border-white/10">
            <CardTitle className="text-lg font-sans text-primary">Application Mode</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">Choose how you want to experience TopHat.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="flex items-center space-x-3">
              <input
                type="checkbox"
                id="holisticMode"
                checked={formData.holisticModeEnabled !== false}
                onChange={(e) => edit({ holisticModeEnabled: e.target.checked })}
                className="h-5 w-5 rounded border-input bg-secondary text-primary focus:ring-primary cursor-pointer"
              />
              <div className="grid gap-1.5 leading-none">
                <Label htmlFor="holisticMode" className="text-sm font-sans text-foreground cursor-pointer">
                  Enable Holistic Mode (Master Dashboard)
                </Label>
                <p className="text-sm text-muted-foreground font-sans">
                  If enabled, TopHat will tie all your active plans together into a unified, interconnected Master Dashboard. If disabled, you can use the individual planners in Classic Mode.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border border-border rounded-sm">
          <CardHeader className="pb-3 border-b border-white/10">
            <CardTitle className="text-lg font-sans text-primary">Economic Assumptions</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">Default rates for markets and inflation.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="returnRate" className="text-sm font-sans text-muted-foreground">Expected Portfolio Return (%)</Label>
              <Input
                id="returnRate"
                type="number" inputMode="decimal"
                step="0.1"
                value={formData.returnRate * 100}
                onChange={(e) => edit({ returnRate: Number(e.target.value) / 100 })}
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inflationRate" className="text-sm font-sans text-muted-foreground">Inflation Rate (%)</Label>
              <Input
                id="inflationRate"
                type="number" inputMode="decimal"
                step="0.1"
                value={formData.inflationRate * 100}
                onChange={(e) => edit({ inflationRate: Number(e.target.value) / 100 })}
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border border-border rounded-sm">
          <CardHeader className="pb-3 border-b border-white/10">
            <CardTitle className="text-lg font-sans text-primary">Retirement Assumptions</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">Default age and withdrawal rules.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentAge" className="text-sm font-sans text-muted-foreground">Current Age</Label>
              <Input
                id="currentAge"
                type="number" inputMode="decimal"
                value={formData.currentAge}
                onChange={(e) => edit({ currentAge: Number(e.target.value) })}
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="retirementAge" className="text-sm font-sans text-muted-foreground">Target Retirement Age</Label>
              <Input
                id="retirementAge"
                type="number" inputMode="decimal"
                value={formData.retirementAge}
                onChange={(e) => edit({ retirementAge: Number(e.target.value) })}
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="withdrawalRate" className="text-sm font-sans text-muted-foreground">Safe Withdrawal Rate (%)</Label>
              <Input
                id="withdrawalRate"
                type="number" inputMode="decimal"
                step="0.1"
                value={formData.withdrawalRate * 100}
                onChange={(e) => edit({ withdrawalRate: Number(e.target.value) / 100 })}
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>
          </CardContent>
        </Card>

        {/* Tax Profile */}
        <Card className="bg-card border border-border rounded-sm">
          <CardHeader className="pb-3 border-b border-white/10">
            <CardTitle className="text-lg font-sans text-primary">Tax Profile</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">Used by the Tax Engine to calculate dynamic effective rates.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="filingStatus" className="text-sm font-sans text-muted-foreground">Filing Status</Label>
              <select
                id="filingStatus"
                value={formData.filingStatus || 'Single'}
                onChange={(e) => edit({ filingStatus: e.target.value as FilingStatus })}
                className="min-h-11 w-full rounded-sm border border-input bg-secondary text-foreground px-3 py-2 text-sm font-sans focus:outline-none focus:border-primary"
              >
                <option value="Single">Single</option>
                <option value="MarriedJointly">Married Filing Jointly</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="stateOfResidence" className="text-sm font-sans text-muted-foreground">State of Residence</Label>
              <select
                id="stateOfResidence"
                value={formData.stateOfResidence || 'TX'}
                onChange={(e) => edit({ stateOfResidence: e.target.value })}
                className="min-h-11 w-full rounded-sm border border-input bg-secondary text-foreground px-3 py-2 text-sm font-sans focus:outline-none focus:border-primary"
              >
                {SUPPORTED_STATES.map(state => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dependents" className="text-sm font-sans text-muted-foreground">Dependents (Child Tax Credit)</Label>
              <Input
                id="dependents"
                type="number" inputMode="decimal"
                value={formData.dependents || 0}
                onChange={(e) => edit({ dependents: Number(e.target.value) })}
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>

            {(() => {
              const totalIncome = (formData.incomes || []).reduce((sum, inc) => sum + inc.amount, 0);
              if (totalIncome === 0) return null;

              const taxResult = calculateTaxes(
                totalIncome,
                formData.filingStatus || 'Single',
                formData.stateOfResidence || 'TX',
                formData.dependents || 0
              );

              return (
                <div className="mt-4 p-4 bg-secondary border border-white/10 rounded-sm">
                  <Label className="text-sm font-sans text-muted-foreground">Calculated Effective Tax Rate</Label>
                  <div className="text-2xl font-bold font-mono text-primary">
                    {(taxResult.effectiveTaxRate * 100).toFixed(1)}%
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">Based on household annual income of ${totalIncome.toLocaleString()}</p>
                </div>
              );
            })()}
          </CardContent>
        </Card>

        <details className="min-w-0 space-y-3 rounded-sm border border-input bg-card p-5 md:col-span-2">
          <summary className="min-h-11 cursor-pointer py-2 font-display text-lg text-primary">Household investment policy</summary>
          <p className="text-sm text-muted-foreground">{formData.householdPolicy
            ? 'These limits apply alongside the destination account’s policy in household deposit comparisons.'
            : 'Initial targets reflect selected portfolio targets. Editing them sets household rules when you save Settings.'} Existing holdings and monthly deposits stay unchanged.</p>
          <HouseholdPolicyFields policy={formData.householdPolicy ?? defaultHouseholdPolicy(selected.portfolios.map(p => contributionAccount(p)))}
            onChange={householdPolicy => edit({ householdPolicy })}/>
        </details>

        {/* Guest previews are scoped to this tab. Never persist their IDs in guest settings. */}
        {!guestStart && <Card className="md:col-span-2 bg-card border border-border rounded-sm">
          <CardHeader className="pb-3 border-b border-white/10">
            <CardTitle className="text-lg font-sans text-primary">Household plans</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">Include each job and account once. Saved scenarios stay separate. Choose income sources here, then map partial replacements and additional jobs on the dashboard. Removing a source clears its replacement links. Goals never create automatic payments.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {selected.issues.map(issue => <p key={issue} className="text-warning text-sm">{issue}</p>)}
            {([
              ['income', 'Income', 'incomePlanIds', 'incomePlanId', selected.incomeSources],
              ['savings', 'Savings goals', 'savingsPlanIds', 'savingsPlanId', selected.savings],
              ['college', 'College goals', 'collegePlanIds', 'collegePlanId', selected.college],
              ['rebalance', 'Portfolios', 'portfolioPlanIds', 'portfolioPlanId', selected.portfolios]
            ] as const).map(([type, label, key, legacy, included]) => (
              <fieldset key={type} className="space-y-2 p-3 border border-input rounded-sm">
                <legend className="px-1 text-sm">{label}</legend>
                {available.filter(p => p.planType === type).map(p => (
                  <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" checked={included.some(item => item.id === p.id)}
                      onChange={event => {
                        const ids = included.map(item => item.id);
                        const next = event.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id);
                        const active = formData.activePlans;
                        const retained = active?.incomeReplacements?.filter(choice =>
                          next.includes(choice.entityId) && (choice.mode === 'additional' || next.includes(choice.replacesEntityId)));
                        edit({ activePlans: { ...active, [key]: next, [legacy]: '',
                          ...(type === 'income' ? retained?.length ? { incomeReplacements: retained } : clearIncomeReplacements() : {})
                        } });
                      }} />
                    {p.planName}
                  </label>
                ))}
                {!available.some(p => p.planType === type) && <small>No saved plans</small>}
              </fieldset>
            ))}
            {(['budget', 'house'] as const).map(type => (
              <label key={type} className="space-y-2 text-sm capitalize">
                {type}
                <select className="block min-h-11 w-full rounded-sm border border-input bg-secondary px-3 min-h-11 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  value={selected[type]?.id ?? ''}
                  onChange={event => edit({ activePlans: {
                    ...formData.activePlans, [type + 'PlanId']: event.target.value
                  } })}>
                  <option value="">None</option>
                  {available.filter(p => p.planType === type).map(p => <option value={p.id} key={p.id}>{p.planName}</option>)}
                </select>
              </label>
            ))}
          </CardContent>
        </Card>}

        <Card className="md:col-span-2 bg-card border border-border rounded-sm">
          <CardHeader className="flex flex-col sm:flex-row justify-between items-start border-b border-white/10 pb-3">
            <div>
              <CardTitle className="text-lg font-sans text-primary">Household & Incomes</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">Manage the people in your household and their baseline annual income. Names in use are locked to preserve plan links.</CardDescription>
            </div>
            <Button onClick={handleAddPayor} variant="outline" size="sm" className="border-primary/40 text-primary hover:bg-primary/10 text-sm font-sans">Add Person</Button>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            {formData.payors && formData.payors.length > 0 ? (
              <div className="space-y-4">
                {formData.payors.map((payorName, idx) => {
                  const incomeEntry = formData.incomes?.find(inc => inc.payorId === payorName);
                  const incomeAmount = incomeEntry ? incomeEntry.amount : 0;
                  return (
                    <div key={idx} className="flex flex-col sm:flex-row items-end gap-4 p-4 border border-white/10 rounded-sm bg-secondary">
                      <div className="space-y-2 flex-1 w-full">
                        <Label htmlFor={`settings-person-${idx}`} className="text-sm font-sans text-muted-foreground">Name / Identifier</Label>
                        <Input
                          id={`settings-person-${idx}`}
                          value={payorName}
                          disabled={referenced(payorName)}
                          onChange={(e) => handleUpdatePayor(payorName, e.target.value)}
                          className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
                        />
                      </div>
                      <div className="space-y-2 flex-1 w-full">
                        <Label htmlFor={`settings-income-${idx}`} className="text-sm font-sans text-muted-foreground">Annual Income ($)</Label>
                        <Input
                          type="number" inputMode="decimal"
                          id={`settings-income-${idx}`}
                          step="any"
                          value={incomeAmount}
                          onChange={(e) => handleUpdateIncome(payorName, Number(e.target.value))}
                          className="bg-secondary border-input text-foreground font-mono text-base focus:border-primary"
                        />
                      </div>
                      <Button
                        variant="destructive"
                        disabled={referenced(payorName)}
                        onClick={() => handleRemovePayor(payorName)}
                        className="bg-rose-500/20 text-error border border-rose-500/40 hover:bg-rose-500/30 text-sm font-sans"
                      >
                        Remove
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No household members configured.</p>
            )}
          </CardContent>
        </Card>
      </fieldset>
    </main>
  );
}
