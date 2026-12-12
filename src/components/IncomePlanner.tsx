import { useState } from "react";
import { useRetirementComparison } from '@/hooks/useRetirementComparison';
import { RetirementComparisonActions, RetirementResults, formatMoney, monthlyChange, type RetirementMeasure } from '@/components/RetirementResults';
import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from "@/contexts/PlansContext";
import { useSettings } from "@/contexts/SettingsContext";
import type { GlobalSettings, IncomePlan } from '@/types/chart';
import { incomeYears, projectIncome, retirementIncome } from '@/lib/calculations/retirement';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { IncomeChart } from "@/components/IncomeChart";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, PlanNameField } from "@/components/PlanFormElements";
import { PlanSelector } from "@/components/PlanSelector";
import { DISASTERS, DisasterType } from "@/lib/simulators/disasters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

const defaultPlan: IncomePlan = {
  id: 'new',
  planName: 'New Income Plan',
  planType: 'income',
  lastUpdated: new Date(),
  details: {
    income: 100000,
    raiseRate: 0.03,
    saveRate: 0.20,
    balance: 100000,
    taxRate: 0.40,
    returnRate: 0.08,
    autoEscalateSavings: true,
    escalationRate: 0.01,
    saveAmount: 20000,
    useGlobalSettings: true,
    employerMatchLimit: 0,
    employerMatchRate: 0
  }
};

export default function IncomePlanner({ 
  planId, 
  initialJob,
  initialBalance,
  initialReturnRate 
}: { 
  planId: string | null;
  initialJob?: IncomePlan;
  initialBalance?: number;
  initialReturnRate?: number;
}) {
  const { user } = useAuth();
  const { plans, isDemoMode } = usePlans();
  const { settings } = useSettings();
  const { plan, editPlan: setPlan, basePlan, comparison, beginComparison, resetComparison, exitComparison, saveVariant, completeSave } = useRetirementComparison<IncomePlan>(() => {
    if (planId) {
      const existing = plans.find(p => p.id === planId);
      if (existing && existing.planType === 'income') return existing as IncomePlan;
    }
    if (initialJob) return initialJob;
    if (initialBalance !== undefined || initialReturnRate !== undefined) {
      return {
        ...defaultPlan,
        details: {
          ...defaultPlan.details,
          balance: initialBalance ?? defaultPlan.details.balance,
          returnRate: initialReturnRate ?? defaultPlan.details.returnRate,
          useGlobalSettings: initialReturnRate === undefined,
        }
      }
    }
    return defaultPlan;
  }, planId);
  const { loading, error, savePlan } = usePlanManagement<IncomePlan>();
  const [comparisonPlanId, setComparisonPlanId] = useState('none');
  const inheritedSettings = comparison ? comparison.settings : settings;
  const usesSettings = plan.details.useGlobalSettings !== false && inheritedSettings !== null;
  const effectiveDetails = {
    ...plan.details,
    ...(usesSettings ? {
      taxRate: inheritedSettings.taxRate,
      returnRate: inheritedSettings.returnRate,
      withdrawalRate: inheritedSettings.withdrawalRate,
    } : {}),
  };
  const currentAge = (usesSettings ? inheritedSettings.currentAge : undefined) ?? plan.details.currentAge ?? 30;
  const years = incomeYears(plan, inheritedSettings);
  const resultPlan = comparison?.starting ?? basePlan;
  const year = comparison?.year ?? new Date().getFullYear();
  const starting = resultPlan ? incomeResult(resultPlan, inheritedSettings, year) : null;
  const savedComparison = !comparison && starting && !starting.error
    ? plans.find((saved): saved is IncomePlan => saved.planType === 'income' && saved.id === comparisonPlanId)
    : undefined;
  const whatIf = comparison
    ? incomeResult(comparison.whatIf, inheritedSettings, year)
    : savedComparison && starting ? incomeResult(savedComparison, settings, year, starting.years) : null;
  const measures: RetirementMeasure[] = starting ? [
    { label: 'Initial gross retirement income / month', starting: starting.grossMonthly, whatIf: whatIf?.grossMonthly },
    { label: 'Retirement balance', starting: starting.balance, whatIf: whatIf?.balance },
    { label: 'Employee savings / month', starting: starting.monthlySavings, whatIf: whatIf?.monthlySavings },
    { label: 'Take-home pay / month', starting: starting.takeHomeMonthly, whatIf: whatIf?.takeHomeMonthly },
  ] : [];
  if (starting && (starting.netMonthly !== null || (whatIf && whatIf.netMonthly !== null))) {
    measures.splice(1, 0, { label: 'Initial after-tax retirement income / month', starting: starting.netMonthly, whatIf: whatIf?.netMonthly });
  }
  if (starting && whatIf) {
    measures.push({ label: 'Employee savings rate', starting: starting.savingsRate, whatIf: whatIf?.savingsRate, percent: true });
  }

  const handleChange = (evt: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = evt.target;
    let newValue: string | number | undefined = value;

    // Handle percentage fields
    if (["raiseRate", "saveRate", "taxRate", "returnRate", "escalationRate", "employerMatchLimit", "employerMatchRate", "withdrawalRate", "retirementTaxRate"].includes(name)) {
      newValue = name === 'retirementTaxRate' && value === '' ? undefined : parseFloat(value) / 100;
    } else if (name !== "planName" && name !== "saveMode") {
      newValue = value === '' ? NaN : Number(value);
    }

    setPlan(prev => ({
      ...prev,
      ...(name === "planName" 
        ? { planName: value }
        : { details: { ...prev.details, [name]: newValue } }
      )
    }));
  };

  const handleToggleChange = (checked: boolean) => {
    setPlan(prev => ({
      ...prev,
      details: { ...prev.details, autoEscalateSavings: checked }
    }));
  };

  const handleGlobalToggleChange = (checked: boolean) => {
    setPlan(prev => ({
      ...prev,
      details: { ...prev.details, useGlobalSettings: checked }
    }));
  };

  const handleDisasterChange = (field: string, value: any) => {
    setPlan(prev => ({
      ...prev,
      details: {
        ...prev.details,
        disasterConfig: {
          ...prev.details.disasterConfig,
          active: prev.details.disasterConfig?.active || false,
          type: prev.details.disasterConfig?.type || 'recession',
          startYear: prev.details.disasterConfig?.startYear ?? 'random',
          [field]: value
        }
      }
    }));
  };

  const handleSave = async () => {
    if ((comparison ? whatIf : starting)?.error) return;
    if (!user) {
      alert("Please sign in to save your plan");
      return;
    }

    try {
      if (comparison) {
        await saveVariant(savePlan);
      } else {
        const savedPlan = await savePlan(basePlan);
        completeSave(basePlan, savedPlan);
      }
    } catch (error) {
      console.error("Error saving plan:", error);
    }
  };

  return (
    <main className="flex flex-col space-y-6">
      <PlanSelector planType="income" currentPlanId={planId || null} basePath="/income" />
      {error && <p role="alert" className="text-rose-400 text-sm">{error}</p>}
      <div className="m-1">
        <Card className="border-border bg-card rounded-md">
          <CardHeader className="space-y-1 p-4 border-b border-border sm:p-6">
            <CardTitle as="h1" className="text-2xl font-display font-semibold text-foreground">
              What could my current savings provide?
            </CardTitle>
            <CardDescription className="text-muted-foreground font-light text-sm">
              Change how much you save to see the estimated income it could provide.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4 sm:px-6">
          <fieldset disabled={loading} className="pt-4 space-y-4">
            {initialJob && <p className="text-sm text-teal-200">Starting with your household estimate. Enter the pay and balance for this job alone. Save, then choose which jobs replace the estimate on your dashboard.</p>}
              <section aria-label="Edit and estimate" className="space-y-4">
                <div className="grid min-w-0 gap-4 md:grid-cols-2 md:gap-6">
                  <div className="min-w-0 space-y-3">
                    <div className="grid w-full max-w-sm items-center gap-1.5">
                      <Label htmlFor="saveMode" className="text-sm font-medium text-foreground">Savings Type</Label>
                      <select
                        id="saveMode"
                        name="saveMode"
                        value={plan.details.saveMode ?? 'rate'}
                        onChange={handleChange}
                        className="min-h-11 min-w-0 w-full rounded-sm border border-input bg-secondary px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <option value="rate">Percentage of Income</option>
                        <option value="fixed">Fixed Dollar Amount</option>
                      </select>
                    </div>
                    {(plan.details.saveMode ?? 'rate') === 'rate' ? (
                      <FormField
                        label="Annual Savings Rate (%)"
                        name="saveRate"
                        value={plan.details.saveRate}
                        onChange={handleChange}
                        placeholder="20"
                        isPercentage
                      />
                    ) : (
                      <FormField isMoney
                        label="Annual Savings Amount ($)"
                        name="saveAmount"
                        value={plan.details.saveAmount ?? 20000}
                        onChange={handleChange}
                        placeholder="20,000"
                      />
                    )}
                  </div>
                  <div className="min-w-0 space-y-2" aria-live="polite" aria-label="Current retirement estimate">
                    <p className="text-sm text-muted-foreground">Estimated initial retirement income before tax</p>
                    <output className="block font-display text-3xl font-semibold tabular-nums text-foreground break-words">{formatMoney((comparison ? whatIf : starting)?.grossMonthly)} <span className="text-base font-normal">/ month</span></output>
                    <p className="text-sm">{Number.isFinite(currentAge + years) && Number.isFinite(years) ? `Age ${currentAge + years} · ${year + years}` : 'Review target date'} · Future dollars</p>
                    <p className="text-sm text-muted-foreground">Saving {formatMoney((comparison ? whatIf : starting)?.monthlySavings)}/month today · Take-home {formatMoney((comparison ? whatIf : starting)?.takeHomeMonthly)}/month.</p>
                    {comparison && <p className="text-sm">{monthlyChange(starting?.takeHomeMonthly, whatIf?.takeHomeMonthly, 'take-home pay')} {monthlyChange(starting?.grossMonthly, whatIf?.grossMonthly, 'retirement income')} Your starting point stays unchanged.</p>}
                    {(comparison ? whatIf : starting)?.error && <p role="alert" className="text-sm text-error">{(comparison ? whatIf : starting)?.error}</p>}
                  </div>
                </div>
                {comparison ? (
                  <RetirementComparisonActions saving={loading} canSave={!!user && !isDemoMode && !!whatIf && !whatIf.error}
                    reset={resetComparison} exit={exitComparison} save={handleSave} />
                ) : (
                  <div className="flex w-full flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={() => {
                      beginComparison(settings, plans);
                    }} disabled={loading || !!starting?.error}>Try a change</Button>
                    <Button onClick={handleSave} disabled={loading || isDemoMode || !!starting?.error}>
                      {loading ? 'Saving…' : plan.id === 'new' ? 'Save Plan' : 'Update Plan'}
                    </Button>
                  </div>
                )}
              </section>
            <PlanNameField value={plan.planName} onChange={handleChange} />
            <details className="border-t border-border pt-3">
              <summary className="cursor-pointer min-h-11 py-2 text-sm font-medium">Assumptions and plan details</summary>
              <div className="space-y-4 pt-3">
            <div className="mb-6 p-4 bg-secondary rounded-sm border border-deco-gold/30 shadow-sm flex items-center justify-between">
              <div>
                <Label className="text-sm font-display uppercase tracking-widest text-deco-gold">Use Global Settings</Label>
                <p className="text-xs text-muted-foreground mt-0.5">Sync Tax Rate, Return Rate, and Withdrawal Rate with your global defaults.</p>
              </div>
              <Switch 
                aria-label="Use Global Settings"
                disabled={!!comparison}
                checked={plan.details.useGlobalSettings !== false} 
                onCheckedChange={handleGlobalToggleChange} 
              />
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div className="grid w-full max-w-sm items-center gap-1.5">
                <Label htmlFor="payorId" className="text-sm font-medium text-foreground">Who earns this?</Label>
                <select
                  id="payorId"
                  name="payorId"
                  value={plan.details.payorId || 'Joint'}
                  onChange={(e) => {
                                    setPlan(prev => ({
                      ...prev,
                      details: { ...prev.details, payorId: e.target.value }
                    }));
                  }}
                  className="min-h-11 min-w-0 w-full rounded-sm border border-input bg-secondary px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <option value="Joint">Joint / All</option>
                  {inheritedSettings?.payors?.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <FormField isMoney
                label="Income in $/year"
                name="income"
                value={plan.details.income}
                onChange={handleChange}
                placeholder="100,000"
              />
              <FormField isMoney
                label="Starting Balance $"
                name="balance"
                value={plan.details.balance}
                onChange={handleChange}
                placeholder="25,000"
              />
              <FormField
                label="Estimated Portfolio Return (%)"
                name="returnRate"
                value={effectiveDetails.returnRate}
                onChange={handleChange}
                placeholder="8"
                isPercentage
                disabled={usesSettings}
              />
              <FormField
                label="Safe Withdrawal Rate (%)"
                name="withdrawalRate"
                value={effectiveDetails.withdrawalRate ?? 0.04}
                onChange={handleChange}
                placeholder="4"
                isPercentage
                disabled={usesSettings}
              />
              {!comparison && <>
                <FormField label="Current Age" name="currentAge" value={currentAge} onChange={handleChange} disabled={usesSettings} />
                <FormField label="Years Until Retirement" name="timelineYears" value={years} onChange={handleChange} />
              </>}
              <FormField label="Expected Retirement Tax (%)" name="retirementTaxRate" value={plan.details.retirementTaxRate ?? ''} onChange={handleChange} isPercentage placeholder="Optional" />
              <FormField
                label="Estimated Annual Raise (%)"
                name="raiseRate"
                value={plan.details.raiseRate}
                onChange={handleChange}
                placeholder="3"
                isPercentage
              />
              <FormField
                label="Payroll Tax Rate (%)"
                name="taxRate"
                value={effectiveDetails.taxRate}
                onChange={handleChange}
                placeholder="40"
                isPercentage
                disabled={usesSettings}
              />
              <FormField
                label="Employer Match up to (%)"
                name="employerMatchLimit"
                value={plan.details.employerMatchLimit ?? 0}
                onChange={handleChange}
                placeholder="5"
                isPercentage
              />
              <FormField
                label="Employer Match Rate (%)"
                name="employerMatchRate"
                value={plan.details.employerMatchRate ?? 0}
                onChange={handleChange}
                placeholder="100"
                isPercentage
              />
            </div>
            
            <div className="mt-8 p-4 bg-secondary rounded-sm border border-white/20 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <Label className="text-base font-semibold text-white">Auto-Escalate Savings (&quot;Save Your Raise&quot;)</Label>
                <p className="text-sm text-muted-foreground">Automatically increase your savings rate every year as your income grows.</p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {(plan.details.autoEscalateSavings ?? true) && (
                  <div className="flex items-center gap-2">
                    <Label htmlFor="escalationRate" className="text-sm font-medium text-foreground">Increase by</Label>
                    <div className="relative w-24">
                      <input
                        id="escalationRate"
                        name="escalationRate"
                        type="number"
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 pr-8"
                        value={((plan.details.escalationRate ?? 0.01) * 100).toFixed(1)}
                        onChange={handleChange}
                        step="0.5"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                    </div>
                  </div>
                )}
                <Switch 
                  aria-label="Save Your Raise"
                  checked={plan.details.autoEscalateSavings ?? true} 
                  onCheckedChange={handleToggleChange} 
                />
              </div>
            </div>

            {/* Disaster Simulator */}
            <div className="mt-6 p-4 bg-rose-950/20 rounded-sm border border-rose-400/30 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label className="text-base font-semibold text-rose-200">Stress Test: Disaster Simulator</Label>
                  <p className="text-sm text-rose-300">Simulate a severe macroeconomic shock to see if your plan survives.</p>
                </div>
                <Switch 
                  aria-label="Disaster Simulator"
                  checked={plan.details.disasterConfig?.active ?? false} 
                  onCheckedChange={(checked) => handleDisasterChange('active', checked)} 
                />
              </div>
              
              {plan.details.disasterConfig?.active && (
                <div className="grid md:grid-cols-2 gap-4 mt-2">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-rose-200">Event Type</Label>
                    <select
                      value={plan.details.disasterConfig.type || 'recession'}
                      onChange={(e) => handleDisasterChange('type', e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-secondary text-white px-3 py-2 text-sm ring-offset-background border-rose-200"
                    >
                      {Object.values(DISASTERS).map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                    {plan.details.disasterConfig.type && (
                      <p className="text-xs text-rose-300 mt-1 italic">
                        {DISASTERS[plan.details.disasterConfig.type as DisasterType]?.historicalContext}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-rose-200">Start Year</Label>
                    <select
                      value={plan.details.disasterConfig.startYear ?? 'random'}
                      onChange={(e) => handleDisasterChange('startYear', e.target.value === 'random' ? 'random' : Number(e.target.value))}
                      className="flex h-10 w-full rounded-md border border-input bg-secondary text-white px-3 py-2 text-sm ring-offset-background border-rose-200"
                    >
                      <option value="random">Random (Surprise Me!)</option>
                      <option value="0">Year 1 (Immediate)</option>
                      <option value="5">Year 5</option>
                      <option value="10">Year 10</option>
                      <option value="20">Year 20 (Just before retirement)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
              </div>
            </details>
          </fieldset>
          </CardContent>

        </Card>
      </div>

      <div className="m-1">
        <Card className="border-border bg-card rounded-md">
          <CardHeader className="flex flex-col sm:flex-row gap-3 justify-between sm:items-center border-b border-white/10">
            <div>
              <CardTitle as="h2" className="text-xl font-display font-semibold text-foreground">
                Retirement Projection
              </CardTitle>
              {starting && !starting.error && (
                <CardDescription className="text-muted-foreground font-light text-xs">
                  Retirement at age {starting.retirementAge} in {starting.years} {starting.years === 1 ? 'year' : 'years'} ({year + starting.years})
                </CardDescription>
              )}
            </div>
            {!comparison && plans.some(saved => saved.planType === 'income' && saved.id !== plan.id) && (
              <div className="flex items-center gap-2">
                <Label htmlFor="comparePlan">Compare with saved plan</Label>
                <select id="comparePlan" value={comparisonPlanId} onChange={event => setComparisonPlanId(event.target.value)}
                  className="h-8 rounded-sm border border-white/10 bg-secondary px-2 text-xs">
                  <option value="none">None</option>
                  {plans.filter(saved => saved.planType === 'income' && saved.id !== plan.id).map(saved => (
                    <option key={saved.id} value={saved.id}>{saved.planName}</option>
                  ))}
                </select>
              </div>
            )}
          </CardHeader>
          <CardContent className="pt-6 flex flex-col gap-6">
            {starting && (!starting.error || (whatIf && !whatIf.error)) && (
              <RetirementResults comparison={!!whatIf} measures={measures} alternativeLabel={savedComparison?.planName} />
            )}
            {!!starting?.chartData.length && <IncomeChart chartData={starting.chartData} secondaryChartData={whatIf?.chartData} />}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function incomeResult(plan: IncomePlan, settings: GlobalSettings | null, year: number, horizon?: number) {
  const inherited = plan.details.useGlobalSettings !== false ? settings : null;
  const currentAge = inherited?.currentAge ?? plan.details.currentAge ?? 30;
  const years = horizon ?? incomeYears(plan, settings);
  const draw = inherited?.withdrawalRate ?? plan.details.withdrawalRate ?? 0.04;
  const tax = plan.details.retirementTaxRate;
  const chartData = projectIncome(plan, settings, year, years);
  const first = chartData[1] ?? chartData[0];
  const balance = chartData.at(-1)?.balance;
  if (!first || balance === undefined || ![balance, first.takeHome, first.netContribution, first.saveRate].every(Number.isFinite) ||
      !Number.isInteger(years) || years < 0 || years > 120 ||
      !Number.isFinite(currentAge) || currentAge < 0 || !Number.isFinite(draw) || draw < 0 || draw > 1 ||
      (tax !== undefined && (!Number.isFinite(tax) || tax < 0 || tax > 1))) {
    return { chartData: [], years, retirementAge: currentAge + years, balance: null, grossMonthly: null, netMonthly: null,
      monthlySavings: null, takeHomeMonthly: null, savingsRate: null, error: 'Review your ages, deposits, growth, withdrawal and tax assumptions.' };
  }
  return {
    chartData,
    years,
    retirementAge: currentAge + years,
    balance,
    grossMonthly: retirementIncome(balance, draw) / 12,
    netMonthly: tax === undefined ? null : retirementIncome(balance, draw, tax) / 12,
    monthlySavings: first.netContribution / 12,
    takeHomeMonthly: first.takeHome / 12,
    savingsRate: first.saveRate * 100,
    error: null,
  };
}
