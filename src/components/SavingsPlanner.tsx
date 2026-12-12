import { useState } from "react";
import { useRetirementComparison } from '@/hooks/useRetirementComparison';
import { RetirementComparisonActions, RetirementResults, type RetirementMeasure } from '@/components/RetirementResults';
import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from "@/contexts/PlansContext";
import { useSettings } from "@/contexts/SettingsContext";
import type { GlobalSettings, Plan, SavingsPlan } from '@/types/chart';
import { projectSavings } from '@/lib/calculations/retirement';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { SavingsChart } from "@/components/SavingsChart";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, PlanNameField } from "@/components/PlanFormElements";
import { PlanSelector } from "@/components/PlanSelector";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const defaultPlan: SavingsPlan = {
  id: 'new',
  planName: 'New Savings Plan',
  planType: 'savings',
  lastUpdated: new Date(),
  details: {
    goalType: 'income_stream',
    desiredIncome: 100000,
    currentAge: 30,
    retirementAge: 65,
    targetAmount: 50000,
    timelineYears: 5,
    currentBalance: 100000,
    taxRate: 0.40,
    taxType: 'preTax',
    futureTaxRateScenario: 'current',
    returnRate: 0.08,
    withdrawalRate: 0.04,
    useGlobalSettings: true
  }
};

export default function SavingsPlanner({ 
  planId, 
  initialGoal,
  initialBalance,
  initialReturnRate 
}: { 
  planId: string | null;
  initialGoal?: SavingsPlan;
  initialBalance?: number;
  initialReturnRate?: number;
}) {
  const { user } = useAuth();
  const { plans, isDemoMode } = usePlans();
  const { settings } = useSettings();
  const { plan, editPlan: setPlan, basePlan, comparison, beginComparison, resetComparison, exitComparison, saveVariant, completeSave } = useRetirementComparison<SavingsPlan>(() => {
    if (planId) {
      const existing = plans.find(p => p.id === planId);
      if (existing?.planType === 'savings') {
        const details = existing.details;
        const goalType = details.goalType ?? (details.desiredIncome !== undefined || details.targetAmount === undefined ? 'income_stream' : 'target_amount');
        return { ...existing, details: { ...details, goalType } };
      }
    }
    if (initialGoal) return initialGoal;
    if (initialBalance !== undefined || initialReturnRate !== undefined) {
      return {
        ...defaultPlan,
        details: {
          ...defaultPlan.details,
          currentBalance: initialBalance ?? defaultPlan.details.currentBalance,
          returnRate: initialReturnRate ?? defaultPlan.details.returnRate,
          useGlobalSettings: initialReturnRate === undefined,
        }
      }
    }
    return defaultPlan;
  }, planId);
  const { loading, error, savePlan } = usePlanManagement<SavingsPlan>();
  const [calculatedPlan, setCalculatedPlan] = useState<SavingsPlan | null>(planId ? basePlan : null);
  const [targetUnit, setTargetUnit] = useState<'month' | 'year'>('month');
  const inheritedSettings = comparison ? comparison.settings : settings;
  const availablePlans = comparison ? comparison.plans : plans;
  const portfolios = availablePlans.filter(saved => saved.planType === 'rebalance' && saved.membership !== 'variant');
  const usesSettings = plan.details.useGlobalSettings !== false && inheritedSettings !== null;
  const effectiveDetails = {
    ...plan.details,
    ...(usesSettings ? {
      taxRate: inheritedSettings.taxRate,
      returnRate: inheritedSettings.returnRate,
      withdrawalRate: inheritedSettings.withdrawalRate,
      currentAge: inheritedSettings.currentAge,
      retirementAge: inheritedSettings.retirementAge,
    } : {}),
  };
  const resultPlan = comparison?.starting ?? calculatedPlan;
  const year = comparison?.year ?? new Date().getFullYear();
  const starting = resultPlan ? savingsResult(resultPlan, inheritedSettings, availablePlans, year) : null;
  const whatIf = comparison ? savingsResult(comparison.whatIf, inheritedSettings, availablePlans, year) : null;
  const measures: RetirementMeasure[] = starting ? [
    { label: 'Required savings / month', starting: starting.monthlySavings, whatIf: whatIf?.monthlySavings },
    { label: 'Required balance at target date', starting: starting.balance, whatIf: whatIf?.balance },
  ] : [];
  if (starting && resultPlan?.details.goalType === 'income_stream') {
    measures.push({ label: 'After-tax income goal / month', starting: starting.incomeGoal, whatIf: whatIf?.incomeGoal });
    if (starting.taxRate > 0 || (whatIf?.taxRate ?? 0) > 0) {
      measures.push({ label: 'Gross retirement income needed / month', starting: starting.grossIncome, whatIf: whatIf?.grossIncome });
    }
  }
  if (starting && (starting.plannedMonthly !== null || (whatIf && whatIf.plannedMonthly !== null))) {
    measures.push(
      { label: 'Planned savings / month', starting: starting.plannedMonthly, whatIf: whatIf?.plannedMonthly },
      { label: 'Savings gap / month', starting: starting.gap, whatIf: whatIf?.gap },
    );
  }

  const handleChange = (evt: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = evt.target;
    let newValue: string | number | undefined = value;

    // Handle percentage fields
    if (["taxRate", "returnRate", "withdrawalRate"].includes(name)) {
      newValue = parseFloat(value) / 100; // Convert from percentage to decimal
    } else if (name === 'desiredIncome') {
      newValue = Number(value) * (targetUnit === 'month' ? 12 : 1);
    } else if (name === 'plannedMonthlySavings') {
      newValue = value === '' ? undefined : Number(value);
    } else if (!["planName", "goalType", "taxType", "futureTaxRateScenario", "linkedPortfolioIds"].includes(name)) {
      newValue = Number(value);
    }

    setPlan(prev => ({
      ...prev,
      ...(name === "planName" 
        ? { planName: value }
        : { details: { ...prev.details, [name]: newValue } }
      )
    }));
  };

  const handleSelectChange = (name: string, value: string) => {
    setPlan(prev => ({
      ...prev,
      details: { ...prev.details, [name]: value }
    }));
  };

  const handlePortfolioToggle = (portfolioId: string) => {
    setPlan(prev => {
      const currentIds = prev.details.linkedPortfolioIds || [];
      const newIds = currentIds.includes(portfolioId) 
        ? currentIds.filter(id => id !== portfolioId)
        : [...currentIds, portfolioId];
      return {
        ...prev,
        details: { ...prev.details, linkedPortfolioIds: newIds }
      };
    });
  };

  const handleGlobalToggleChange = (checked: boolean) => {
    setPlan(prev => ({
      ...prev,
      details: { ...prev.details, useGlobalSettings: checked }
    }));
  };

  const handleSave = async () => {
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
    <main className="flex flex-col">
      <PlanSelector planType="savings" currentPlanId={planId || null} basePath="/savings" />
      {error && <p role="alert" className="text-rose-400 text-sm">{error}</p>}
      <div className="m-1">
        <Card className="bg-card/60 backdrop-blur-md border border-deco-gold/20 shadow-2xl rounded-sm">
          <CardHeader className="space-y-1 pb-4 border-b border-white/10">
            <CardTitle className="text-2xl font-display font-semibold uppercase tracking-widest text-deco-gold">
              Savings Planner
            </CardTitle>
            <CardDescription className="text-muted-foreground font-light text-xs">
              What do I need to save today for the retirement income I want?
            </CardDescription>
          </CardHeader>
          <CardContent>
          <fieldset disabled={loading} className="pt-6 space-y-6">
            <PlanNameField value={plan.planName} onChange={handleChange} />
            
            <div className="mb-6 p-4 bg-slate-900/90 rounded-sm border border-deco-gold/30 shadow-sm flex items-center justify-between">
              <div>
                <Label className="text-xs font-display uppercase tracking-widest text-deco-gold">Use Global Settings</Label>
                <p className="text-xs text-muted-foreground">Sync Ages, Tax Rate, Return Rate, and Withdrawal Rate with your defaults.</p>
              </div>
              <Switch 
                aria-label="Use Global Settings"
                disabled={!!comparison}
                checked={plan.details.useGlobalSettings !== false} 
                onCheckedChange={handleGlobalToggleChange} 
              />
            </div>

            <div className="grid md:grid-cols-3 gap-6 mb-6">
              <div className="flex flex-col gap-1.5">
                <Label className="text-sm font-medium text-slate-200">Goal Type</Label>
                <Select disabled={!!comparison} value={plan.details.goalType} onValueChange={(val) => handleSelectChange('goalType', val)}>
                  <SelectTrigger aria-label="Goal Type">
                    <SelectValue placeholder="Select Goal Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="income_stream">Income Stream (Retirement)</SelectItem>
                    <SelectItem value="target_amount">Target Amount (Down Payment, Car)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label className="text-sm font-medium text-slate-200">Tax Treatment</Label>
                <Select value={plan.details.taxType || 'preTax'} onValueChange={(val) => handleSelectChange('taxType', val)}>
                  <SelectTrigger aria-label="Tax Treatment">
                    <SelectValue placeholder="Select Tax Treatment" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="preTax">Pre-Tax (e.g. Traditional 401k/IRA)</SelectItem>
                    <SelectItem value="postTax">Post-Tax (e.g. Roth, Standard Brokerage, Cash)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {plan.details.goalType === 'income_stream' && (
                <div className="flex flex-col gap-1.5">
                  <Label className="text-sm font-medium text-slate-200">Future Tax Rate Scenario</Label>
                  <Select value={plan.details.futureTaxRateScenario || 'current'} onValueChange={(val) => handleSelectChange('futureTaxRateScenario', val)}>
                    <SelectTrigger aria-label="Future Tax Rate Scenario">
                      <SelectValue placeholder="Select Scenario" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="current">Current Rate (Expected)</SelectItem>
                      <SelectItem value="higher">Higher Taxes (+10%)</SelectItem>
                      <SelectItem value="lower">Lower Taxes (-10%)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              
              <div className="flex flex-col gap-2">
                <Label className="text-xs font-display uppercase tracking-widest text-muted-foreground">Linked Portfolios</Label>
                <p className="text-xs text-zinc-300">This standalone estimate uses the full linked balance and the goal’s return. The dashboard applies account shares, restrictions and account growth rates.</p>
                <div className="flex flex-col gap-1.5 p-3 border border-white/20 rounded-sm bg-slate-950 max-h-40 overflow-y-auto">
                  {portfolios.length === 0 && (
                    <span className="text-xs text-muted-foreground italic">No portfolios available.</span>
                  )}
                  {portfolios.map(p => {
                    const isChecked = (plan.details.linkedPortfolioIds || []).includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-white/5 p-1 rounded text-white">
                        <input 
                          type="checkbox" 
                          checked={isChecked} 
                          onChange={() => handlePortfolioToggle(p.id)}
                          className="rounded border-white/20 bg-slate-900 w-4 h-4 text-deco-gold focus:ring-deco-gold"
                        />
                        <span className="font-medium text-white">{p.planName}</span>
                        {(p as any).details?.institution && <span className="text-xs text-muted-foreground">({(p as any).details.institution})</span>}
                      </label>
                    );
                  })}
                </div>
                {plan.details.linkedPortfolioIds?.some(id => !portfolios.some(portfolio => portfolio.id === id)) && (
                  <Button variant="outline" size="sm" onClick={() => setPlan(prev => ({
                    ...prev, details: { ...prev.details, linkedPortfolioIds: [] },
                  }))}>Use manual balance</Button>
                )}
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {plan.details.goalType === 'income_stream' ? (
                <>
                  <div className="grid gap-2">
                    <Label htmlFor="targetUnit" className="text-xs text-muted-foreground">Income target period</Label>
                    <select id="targetUnit" value={targetUnit} onChange={event => setTargetUnit(event.target.value as 'month' | 'year')}
                      className="h-9 rounded-sm border border-white/20 bg-slate-900 px-2 text-sm">
                      <option value="month">Monthly</option>
                      <option value="year">Annual</option>
                    </select>
                  </div>
                  <FormField label={`Desired ${targetUnit === 'month' ? 'Monthly' : 'Annual'} Income ($)`} name="desiredIncome"
                    value={(plan.details.desiredIncome ?? 0) / (targetUnit === 'month' ? 12 : 1)} onChange={handleChange} />
                  {!comparison && <>
                    <FormField label="Current Age" name="currentAge" value={effectiveDetails.currentAge ?? 30} onChange={handleChange} disabled={usesSettings} />
                    <FormField label="Retirement Age" name="retirementAge" value={effectiveDetails.retirementAge ?? 65} onChange={handleChange} disabled={usesSettings} />
                  </>}
                  <FormField label="Annual Withdrawal Rate (%)" name="withdrawalRate" value={effectiveDetails.withdrawalRate ?? 0.04} onChange={handleChange} isPercentage disabled={usesSettings} />
                </>
              ) : (
                <>
                  <FormField label="Target Amount ($)" name="targetAmount" value={plan.details.targetAmount ?? 0} onChange={handleChange} placeholder="50000" />
                  {!comparison && <FormField label="Timeline (Years)" name="timelineYears" value={plan.details.timelineYears ?? 5} onChange={handleChange} /> }
                </>
              )}
              
              <FormField label="Current Balance ($)" name="currentBalance" value={plan.details.currentBalance ?? 0} onChange={handleChange} placeholder="25000" />
              <FormField label="Estimated Portfolio Return (%)" name="returnRate" value={effectiveDetails.returnRate ?? 0} onChange={handleChange} placeholder="8" isPercentage disabled={usesSettings} />
              {plan.details.goalType === 'income_stream' && plan.details.taxType !== 'postTax' && (
                <FormField label="Retirement Tax Rate (%)" name="taxRate" value={effectiveDetails.taxRate ?? 0} onChange={handleChange} isPercentage disabled={usesSettings} />
              )}
              <FormField label="Planned Savings per Month ($)" name="plannedMonthlySavings" value={plan.details.plannedMonthlySavings ?? ''} onChange={handleChange} placeholder="Optional" />
            </div>
            
          </fieldset>
          </CardContent>
          <CardFooter className="bg-slate-950/80 border-t border-white/10 py-4">
            {comparison ? (
              <RetirementComparisonActions saving={loading} canSave={!!user && !isDemoMode && !!whatIf && !whatIf.error}
                reset={resetComparison} exit={exitComparison} save={handleSave} />
            ) : (
              <div className="flex w-full flex-wrap items-center gap-2">
                <Button variant={calculatedPlan === basePlan ? "outline" : "default"} onClick={() => setCalculatedPlan(basePlan)}>{calculatedPlan ? 'Recalculate' : 'Calculate'}</Button>
                <Button variant="outline" onClick={() => {
                  setCalculatedPlan(basePlan);
                  beginComparison(settings, plans);
                }} disabled={loading}>Try a change</Button>
                <Button onClick={handleSave} disabled={loading || isDemoMode}>
                  {loading ? 'Saving…' : plan.id === 'new' ? 'Save Plan' : 'Update Plan'}
                </Button>
              </div>
            )}
          </CardFooter>
        </Card>
      </div>

      <div className="m-1">
        <Card className="bg-card/60 backdrop-blur-md border border-deco-gold/20 shadow-2xl rounded-sm">
          <CardHeader className="flex gap-3 border-b border-white/10">
            <CardTitle className="text-2xl font-display font-semibold uppercase tracking-widest text-deco-gold">
              Savings Required
            </CardTitle>
            {starting && !starting.error && (
              <CardDescription className="text-muted-foreground font-light text-xs">
                {starting.endAge !== null ? `Retirement at age ${starting.endAge} in ${starting.years} ${starting.years === 1 ? 'year' : 'years'}` : `Target in ${starting.years} ${starting.years === 1 ? 'year' : 'years'}`} ({year + starting.years})
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            {starting?.error && <p role="alert" className="text-rose-400 text-sm">{starting.error}</p>}
            {whatIf?.error && whatIf.error !== starting?.error && <p role="alert" className="text-rose-400 text-sm">{whatIf.error}</p>}
            {starting && (!starting.error || (whatIf && !whatIf.error)) && (
              <RetirementResults comparison={!!comparison} measures={measures} />
            )}
            {!!starting?.chartData.length && <SavingsChart chartData={starting.chartData} secondaryChartData={whatIf?.chartData} />}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function savingsResult(plan: SavingsPlan, settings: GlobalSettings | null, plans: Plan[], year: number) {
  const result = projectSavings(plan, settings, plans, year);
  const details = plan.details;
  const inherited = details.useGlobalSettings !== false ? settings : null;
  const incomeGoal = details.goalType === 'income_stream';
  const age = inherited?.currentAge ?? details.currentAge ?? 30;
  const endAge = incomeGoal ? inherited?.retirementAge ?? details.retirementAge ?? 65 : null;
  const years = endAge === null ? details.timelineYears ?? 5 : endAge - age;
  const plannedMonthly = details.plannedMonthlySavings ?? null;
  if (plannedMonthly !== null && (!Number.isFinite(plannedMonthly) || plannedMonthly < 0)) {
    return { ...result, chartData: [], years, endAge, incomeGoal: null, grossIncome: null, balance: null, monthlySavings: null,
      plannedMonthly: null, gap: null, error: 'Enter a nonnegative amount for planned monthly savings.' };
  }
  const monthlySavings = result.error ? null : result.requiredSavings / 12;
  const incomeGoalMonthly = incomeGoal && !result.error ? (details.desiredIncome ?? 0) / 12 : null;
  return {
    ...result,
    years,
    endAge,
    monthlySavings,
    balance: result.error ? null : result.targetBalance,
    plannedMonthly,
    incomeGoal: incomeGoalMonthly,
    grossIncome: incomeGoalMonthly === null ? null : incomeGoalMonthly / (1 - result.taxRate),
    gap: monthlySavings === null || plannedMonthly === null ? null : Math.max(0, monthlySavings - plannedMonthly),
  };
}
