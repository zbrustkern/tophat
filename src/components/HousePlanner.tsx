"use client"

import { useState } from "react";
import { usePlanDraft } from '@/hooks/usePlanDraft';
import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from "@/contexts/PlansContext";
import { useSettings } from "@/contexts/SettingsContext";
import { HousePlan, HouseDetails } from '@/types/chart';
import { mortgageComparison, useHouseCalculations } from '@/hooks/useHouseCalculations';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, PlanNameField } from "@/components/PlanFormElements";
import { PlanSelector } from "@/components/PlanSelector";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getPropertyTaxRateForState } from '@/lib/taxes/propertyTaxes';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';

const defaultPlan: HousePlan = {
  id: 'new',
  planName: 'Home Plan',
  planType: 'house',
  lastUpdated: new Date(),
  details: {
    status: 'owned',
    currentValue: 500000,
    currentLoanBalance: 400000,
    interestRate: 0.05,
    remainingTermMonths: 360,
    annualHomeInsurance: 1500,
    annualMaintenance: 2000,
    appreciationRate: 0.03,
    state: 'IL',
    annualPropertyTaxRate: 0.0208,
    useAdvancedPropertyTax: false,
    assessmentRatio: 0.3333,
    homesteadExemption: 8000,
    localTaxRate: 0.06
  }
};

export default function HousePlanner({ planId }: { planId: string | null }) {
  const [isDirty, setIsDirty] = useState(false);
  const { user } = useAuth();
  const { plans, isDemoMode } = usePlans();
  const { settings } = useSettings();

  const { plan, setPlan, completeSave } = usePlanDraft<HousePlan>(() => {
    if (planId) {
      const existing = plans.find(p => p.id === planId);
      if (existing && existing.planType === 'house') return existing as HousePlan;
    }
    return defaultPlan;
  }, planId);

  const { calculateHouseData } = useHouseCalculations();
  const [projection, setProjection] = useState<HousePlan | null>(planId ? plan : null);
  const chartData = projection ? calculateHouseData(projection, settings) : [];
  const mortgage = projection ? mortgageComparison(projection.details) : null;
  const final = chartData.at(-1);
  const formatDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format;
  const { loading, error, savePlan } = usePlanManagement<HousePlan>();

  const handleChange = (evt: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setIsDirty(true);
    const { name, value } = evt.target;
    let newValue: string | number | undefined = value;

    if (value === '' && ['refinanceRate', 'refinanceTermMonths'].includes(name)) {
      newValue = undefined;
    } else if (["interestRate", "annualPropertyTaxRate", "appreciationRate", "refinanceRate", "assessmentRatio", "localTaxRate"].includes(name)) {
      newValue = parseFloat(value) / 100;
      if (isNaN(newValue)) newValue = 0;
    } else if (name !== "planName" && name !== "status" && name !== "state") {
      newValue = Number(value);
    }

    setPlan(prev => {
      const newPlan = {
        ...prev,
        ...(name === "planName"
          ? { planName: value }
          : { details: { ...prev.details, [name]: newValue } })
      };

      // Auto-update tax rate if state changes
      if (name === 'state' && typeof newValue === 'string' && newValue.length === 2) {
        newPlan.details.annualPropertyTaxRate = getPropertyTaxRateForState(newValue);
      }

      return newPlan;
    });
  };

  const handleSelectChange = (name: string, value: string) => {
    setIsDirty(true);
    setPlan(prev => ({
      ...prev,
      details: {
        ...prev.details,
        [name]: value
      }
    }));
  };

  const handlePortfolioToggle = (portfolioId: string) => {
    setIsDirty(true);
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

  const updateChart = () => {
    setIsDirty(false);
    setProjection(plan);
  };

  const handleSave = async () => {
    if (!user) {
      alert("Please sign in to save your plan");
      return;
    }
    try {
      const savedPlan = await savePlan(plan);
      if (completeSave(plan, savedPlan)) {
        setIsDirty(false);
        setProjection(savedPlan);
      }
    } catch (error) {
      console.error("Error saving plan:", error);
    }
  };

  return (
    <main className="flex flex-col gap-6">
      <PlanSelector planType="house" currentPlanId={planId || null} basePath="/house" />
      {error && <p role="alert" className="text-error text-sm">{error}</p>}
      <Card className="bg-card border border-border rounded-sm">
        <CardHeader className="space-y-1 pb-4 border-b border-white/10">
          <CardTitle as="h1" className="text-2xl font-display font-semibold text-foreground">
            Real Estate
          </CardTitle>
          <CardDescription className="text-muted-foreground font-light text-sm">
            Compare monthly principal and interest, payoff time, and total interest for your current loan and a refinance.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          <PlanNameField value={plan.planName} onChange={handleChange} />

          <div className="grid md:grid-cols-3 gap-6 mt-6">
            <FormField label="Current Home Value ($)" name="currentValue" value={plan.details.currentValue ?? 0} onChange={handleChange} placeholder="600000" />
            <FormField label="Current Loan Balance ($)" name="currentLoanBalance" value={plan.details.currentLoanBalance ?? 0} onChange={handleChange} placeholder="400000" />
            <FormField label="Interest Rate (%)" name="interestRate" value={plan.details.interestRate ?? 0.05} onChange={handleChange} isPercentage placeholder="5" />
            <FormField label="Remaining Term (Months)" name="remainingTermMonths" value={plan.details.remainingTermMonths ?? 360} onChange={handleChange} placeholder="360" />
            <FormField label="Annual Home Insurance ($)" name="annualHomeInsurance" value={plan.details.annualHomeInsurance ?? 0} onChange={handleChange} placeholder="1500" />
            <FormField label="Annual Maintenance ($)" name="annualMaintenance" value={plan.details.annualMaintenance ?? 0} onChange={handleChange} placeholder="2000" />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="house-state" className="text-sm font-sans text-muted-foreground">State</Label>
              <input
                type="text"
                id="house-state"
                name="state"
                maxLength={2}
                value={plan.details.state || ''}
                onChange={handleChange}
                placeholder="e.g. IL"
                className="flex min-h-11 w-full rounded-sm border border-input bg-secondary px-3 py-2 text-foreground uppercase focus:border-primary text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <FormField label="Annual Appreciation (%)" name="appreciationRate" value={plan.details.appreciationRate ?? 0.03} onChange={handleChange} isPercentage placeholder="3" />

            <div className="flex flex-col gap-2">
              <Label className="text-sm font-sans text-muted-foreground">Linked Portfolios</Label>
              <div className="flex flex-col gap-1.5 p-3 border border-input rounded-sm bg-secondary max-h-40 overflow-y-auto">
                {plans.filter(p => p.planType === 'rebalance').length === 0 && (
                  <span className="text-sm text-muted-foreground italic">No portfolios available.</span>
                )}
                {plans.filter(p => p.planType === 'rebalance').map(p => {
                  const isChecked = (plan.details.linkedPortfolioIds || []).includes(p.id);
                  return (
                    <label key={p.id} className="flex min-h-11 flex-wrap items-center gap-2 text-sm cursor-pointer hover:bg-white/5 p-1 rounded text-foreground">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handlePortfolioToggle(p.id)}
                        className="rounded border-input bg-secondary w-4 h-4 text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-foreground">{p.planName}</span>
                      {(p as any).details?.institution && <span className="text-sm text-muted-foreground">({(p as any).details.institution})</span>}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-8 p-4 bg-secondary rounded-sm border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-sans text-primary">Property Tax Configuration</h3>
              <div className="flex items-center space-x-2">
                <Switch
                  id="advanced-tax"
                  checked={plan.details.useAdvancedPropertyTax || false}
                  onCheckedChange={(checked) => {
                    setPlan(p => ({ ...p, details: { ...p.details, useAdvancedPropertyTax: checked } }));
                    setIsDirty(true);
                  }}
                />
                <Label htmlFor="advanced-tax" className="font-display text-sm uppercase tracking-wider text-foreground cursor-pointer">Advanced (e.g. IL EAV) Mode</Label>
              </div>
            </div>

            {plan.details.useAdvancedPropertyTax ? (
              <div className="grid md:grid-cols-3 gap-6">
                <FormField label="Assessment Ratio (e.g., 33.33%)" name="assessmentRatio" value={plan.details.assessmentRatio ?? 0.3333} onChange={handleChange} isPercentage placeholder="33.33" />
                <FormField label="Homestead Exemption ($)" name="homesteadExemption" value={plan.details.homesteadExemption ?? 8000} onChange={handleChange} placeholder="8000" />
                <FormField label="Local Tax Rate (%)" name="localTaxRate" value={plan.details.localTaxRate ?? 0.06} onChange={handleChange} isPercentage placeholder="6.5" />
              </div>
            ) : (
              <div className="grid md:grid-cols-3 gap-6">
                <FormField label="Annual Property Tax Rate (%)" name="annualPropertyTaxRate" value={plan.details.annualPropertyTaxRate ?? 0} onChange={handleChange} isPercentage placeholder="2.08" />
              </div>
            )}
          </div>

          <div className="mt-8 p-4 bg-secondary rounded-sm border border-white/10">
            <h3 className="text-sm font-sans text-primary mb-4">Scenario Analysis</h3>
            <div className="grid md:grid-cols-3 gap-6">
              <FormField label="Extra Monthly Principal ($)" name="extraMonthlyPayment" value={plan.details.extraMonthlyPayment ?? 0} onChange={handleChange} placeholder="200" />
              <FormField label="Refinance Rate (%)" name="refinanceRate" value={plan.details.refinanceRate ?? ''} onChange={handleChange} isPercentage placeholder="4.5" />
              <FormField label="Refinance Term (Months)" name="refinanceTermMonths" value={plan.details.refinanceTermMonths ?? ''} onChange={handleChange} placeholder="360" />
            </div>
          </div>
        </CardContent>
        <CardFooter className="bg-secondary border-t border-white/10 py-4 flex-wrap gap-2 justify-between">
          <Button onClick={updateChart} className={isDirty ? "bg-primary hover:bg-primary/90 text-primary-foreground font-sans text-sm font-semibold" : "bg-secondary text-muted-foreground font-display uppercase text-sm"}>
            {isDirty ? "Calculate" : "Recalculate"}
          </Button>
          <Button variant="outline" onClick={handleSave} disabled={loading || isDemoMode}>
            {loading ? 'Saving…' : plan.id === 'new' ? 'Save Plan' : 'Update Plan'}
          </Button>
        </CardFooter>
      </Card>

      {isDirty && projection && <p role="status" className="text-sm text-warning">Results reflect your last calculation. Calculate to include your latest edits.</p>}
      {projection && !final && <p role="alert" className="text-error text-sm">Enter valid mortgage rates, balances and whole-month terms up to 1,200 months.</p>}
      {mortgage && final && (
        <Card className="bg-card border border-border rounded-sm">
          <CardHeader className="border-b border-white/10">
            <CardTitle className="text-xl font-display font-semibold text-primary">Amortization & Value</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-sm border border-white/10 p-3">
                <h3 className="font-semibold">Current mortgage</h3>
                <p>{formatDollars(mortgage.basePayment)} per month in principal and interest</p>
                <p className="text-sm text-muted-foreground">{formatDollars(final.totalInterestPaid)} total interest</p>
                <p className="text-sm text-muted-foreground">{chartData.find(point => point.principalBalance === 0)?.month ?? mortgage.baseTerm} months to payoff</p>
              </div>
              {mortgage.hasScenario && <div className="rounded-sm border border-primary/30 p-3">
                <h3 className="font-semibold">What if</h3>
                <p>{formatDollars(mortgage.scenarioPayment)} per month including extra principal</p>
                <p className="text-sm text-muted-foreground">{formatDollars(final.scenarioTotalInterestPaid)} total interest</p>
                <p className="text-sm text-muted-foreground">{chartData.find(point => point.scenarioPrincipalBalance === 0)?.month ?? mortgage.scenarioTerm} months to payoff</p>
              </div>}
            </div>
            <p className="text-sm text-muted-foreground">Loan balances in dollars over months · Current mortgage: dashed blue{mortgage.hasScenario && '; What if: solid gold'}.</p>
            <div role="img" aria-label="Home value and loan balance projection; yearly values follow" className="h-[300px] sm:h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorPrimary" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-baseline))" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="hsl(var(--chart-baseline))" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorTarget" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--muted-foreground))" stopOpacity={0.5}/>
                    <stop offset="95%" stopColor="hsl(var(--muted-foreground))" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorScenario" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.6}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" label={{ fill: 'hsl(var(--muted-foreground))', value: 'Months', position: 'insideBottomRight', offset: 0 }} />
                <YAxis stroke="hsl(var(--muted-foreground))" tickFormatter={(val) => `$${(val/1000).toFixed(0)}k`} />
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))', borderColor: 'hsl(var(--input))' }} formatter={(value: number) => `$${value.toLocaleString(undefined, {maximumFractionDigits:0})}`} />
                <Legend />

                  <Area type="monotone" name="Home Value" dataKey="homeValue" isAnimationActive={false} stroke="hsl(var(--muted-foreground))" fillOpacity={1} fill="url(#colorTarget)" />
                  <Area type="monotone" name="Base Loan Balance" dataKey="principalBalance" stroke="hsl(var(--chart-baseline))" strokeWidth={2} strokeDasharray="6 4" isAnimationActive={false} fillOpacity={1} fill="url(#colorPrimary)" />
                  {mortgage.hasScenario && (
                    <Area type="monotone" name="Scenario Loan Balance" dataKey="scenarioPrincipalBalance" stroke="hsl(var(--primary))" strokeWidth={3} isAnimationActive={false} fillOpacity={1} fill="url(#colorScenario)" />
                  )}
              </AreaChart>
            </ResponsiveContainer>
            </div>
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Yearly balances in dollars</summary>
              <div role="region" aria-label="Mortgage projection values" tabIndex={0} className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <table className="w-full text-sm tabular-nums">
                  <caption className="sr-only">Home value and mortgage balances, including the final month</caption>
                  <thead><tr><th scope="col" className="p-2 text-left">Month</th><th scope="col" className="p-2 text-right">Home value</th><th scope="col" className="p-2 text-right">Current mortgage</th>{mortgage.hasScenario && <th scope="col" className="p-2 text-right">What if</th>}</tr></thead>
                  <tbody>{chartData.filter((row, index) => row.month % 12 === 0 || index === chartData.length - 1).map(row => <tr key={row.month} className="border-t border-border">
                    <th scope="row" className="p-2 text-left">{row.month}</th><td className="p-2 text-right whitespace-nowrap">{formatDollars(row.homeValue)}</td><td className="p-2 text-right whitespace-nowrap">{formatDollars(row.principalBalance)}</td>{mortgage.hasScenario && <td className="p-2 text-right whitespace-nowrap">{formatDollars(row.scenarioPrincipalBalance)}</td>}
                  </tr>)}</tbody>
                </table>
              </div>
            </details>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
