"use client";

import { useRef, useState } from "react";
import { usePlanDraft } from '@/hooks/usePlanDraft';
import { useAuth } from '@/contexts/AuthContext';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { usePlans } from '@/contexts/PlansContext';
import { RebalancePlan, Asset } from '@/types/chart';
import { usePortfolioLogic } from '@/hooks/usePortfolioLogic';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { Button } from "@/components/ui/button";
import { PlanSelector } from "@/components/PlanSelector";
import { FormField, PlanNameField } from "@/components/PlanFormElements";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Trash2, Plus, RefreshCw, Camera, History } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getFunctions, httpsCallable } from "firebase/functions";
import { applyPortfolioQuotes, equitySymbols, loadPortfolioQuotes, reconstructPortfolio } from '@/lib/portfolioMarketData';
import { db } from '@/lib/firebase/firestore';
import { HistoryTracker } from "./HistoryTracker";
import { LiveOptionsScanner } from "./LiveOptionsScanner";
import { todayDate } from '@/lib/calculations/college';
import { PortfolioReview } from './PortfolioReview';
import { useSettings } from '@/contexts/SettingsContext';
import { contributionAccount, contributionContext, type ContributionContext } from '@/lib/contributionContext';
import { policyIssue } from '@/lib/calculations/contribution';
import { ContributionComparison } from './ContributionComparison';
import { ContributionPolicyFields } from './ContributionPolicyFields';
import { defaultSpeculativeCap } from '@/lib/calculations/portfolio';

const defaultPlan: RebalancePlan = {
  id: 'new',
  planName: 'Portfolio Plan',
  planType: 'rebalance',
  lastUpdated: new Date(),
  details: {
    currentCash: 50000,
    currentEquity: 100000,
    targetAnnualReturn: 0.08,
    initialPrincipal: 150000,
    monthlyContribution: 2000,
    mockVix: 15,
    monthsElapsed: 0,
    assets: []
  }
};

export default function DeploymentDashboard({ planId }: { planId?: string | null }) {
  const { user } = useAuth();
  const { plans, isDemoMode } = usePlans();
  const { settings, loading: settingsLoading, error: settingsError } = useSettings();
  const [comparison, setComparison] = useState<ContributionContext | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { scope, isCurrentScope } = useFinanceScope();
  const { loading: saving, error, savePlan, takeSnapshot } = usePlanManagement<RebalancePlan>();
  const { toast } = useToast();
  const [isSnapshotting, setIsSnapshotting] = useState(false);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);

  const { plan, setPlan, isDraftDirty, completeSave, navigate } = usePlanDraft<RebalancePlan>(() => {
    if (planId) {
      const existing = plans.find(p => p.id === planId);
      if (existing && existing.planType === 'rebalance') return existing as RebalancePlan;
    }
    return { ...defaultPlan, details: { ...defaultPlan.details, startDate: todayDate() } };
  }, planId, comparison !== null);

  const { calculateRebalanceData } = usePortfolioLogic();
  const results = calculateRebalanceData(plan);
  const d = plan.details;
  const policyError = d.contributionPolicy && policyIssue(d.contributionPolicy);
  const blocked = results.errors.length > 0 || !!policyError;
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [quoteStatus, setQuoteStatus] = useState<string | null>(null);

  const refreshPrices = async () => {
    if (isDemoMode || scope.kind === 'loading' || !isCurrentScope() || !equitySymbols(plan.details).length) return;
    setIsRefreshing(true);
    setQuoteStatus(null);
    try {
      const fetchQuote = httpsCallable<{ symbol: string }, { success: boolean; price?: number }>(getFunctions(), 'fetch_quote');
      const { prices, unavailable } = await loadPortfolioQuotes(plan.details, async symbol => {
        const { data } = await fetchQuote({ symbol });
        return data.success ? data.price : undefined;
      });
      if (!isCurrentScope()) return;
      if (!prices.size) {
        setQuoteStatus('No quotes were refreshed. Your previous prices and VIX are still in use.');
        return;
      }
      setPlan(previous => {
        const details = applyPortfolioQuotes(previous.details, plan.details, prices);
        return details === previous.details ? previous : { ...previous, details };
      });
      setQuoteStatus(unavailable.length
        ? `Previous values retained for ${unavailable.join(', ')}. Market timestamps are unavailable.`
        : 'Latest available quotes retrieved. Market timestamps are unavailable.');
    } catch {
      if (isCurrentScope()) setQuoteStatus('Could not refresh quotes. Your previous prices and VIX are still in use.');
    } finally {
      if (isCurrentScope()) setIsRefreshing(false);
    }
  };

  const handleChange = (evt: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = evt.target;
    if (name === 'cashTarget' && value === '') {
      const details = { ...d };
      delete details.cashTarget;
      setPlan({ ...plan, details });
      return;
    }
    let newValue: string | number = value;

    if (["targetAnnualReturn", "cashTarget", "speculativeCap"].includes(name)) {
      newValue = Number(value) / 100;
    } else if (name === "startDate" || name === "institution") {
      newValue = value; // string
    } else if (name !== "planName") {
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
      details: {
        ...prev.details,
        [name]: value
      }
    }));
  };

  const handleAssetChange = (id: string, field: keyof Asset, value: string | number) => {
    setPlan(prev => {
      const newAssets = [...(prev.details.assets || [])];
      const idx = newAssets.findIndex(a => a.id === id);
      if (idx !== -1) {
        const updated = { ...newAssets[idx], [field]: value };
        if (field === 'targetAllocation' && value === '') delete updated.targetAllocation;
        if (field === 'type' && value === 'cash') {
          delete updated.riskTier;
          delete updated.targetAllocation;
        }
        newAssets[idx] = updated;
      }
      return { ...prev, details: { ...prev.details, assets: newAssets } };
    });
  };

  const addAsset = () => {
    setPlan(prev => {
      const newAsset: Asset = { id: Math.random().toString(36).substr(2, 9), symbol: '', type: 'equity', price: 0, shares: 0 };
      return { ...prev, details: { ...prev.details, assets: [...(prev.details.assets || []), newAsset] } };
    });
  };

  const removeAsset = (id: string) => {
    setPlan(prev => {
      return { ...prev, details: { ...prev.details, assets: (prev.details.assets || []).filter(a => a.id !== id) } };
    });
  };

  const handleSave = async () => {
    if (blocked) return;
    if (!user) {
      toast({ title: "Authentication Required", description: "Please sign in to save your plan.", variant: "destructive" });
      return;
    }
    try {
      const savedPlan = await savePlan(plan);
      completeSave(plan, savedPlan);
      toast({ title: "Plan Saved", description: "Your changes have been saved successfully." });
    } catch (e) {
      console.error("Failed to save:", e);
      toast({ title: "Error", description: "Failed to save plan.", variant: "destructive" });
    }
  };

  const handleSnapshot = async () => {
    if (scope.kind !== 'account' || !isCurrentScope()) return;
    if (!plan.id || plan.id === 'new') {
      toast({ title: "Error", description: "You must save the plan before taking a snapshot.", variant: "destructive" });
      return;
    }
    setIsSnapshotting(true);
    try {
      await takeSnapshot(plan.id);
      if (!isCurrentScope()) return;
      setHistoryRevision(revision => revision + 1);
      toast({ title: "Snapshot Saved", description: "Your portfolio history has been recorded for today." });
    } catch (e) {
      if (isCurrentScope()) toast({ title: "Error", description: "Failed to save snapshot.", variant: "destructive" });
    } finally {
      if (isCurrentScope()) setIsSnapshotting(false);
    }
  };

  const handleBackfill = async () => {
    if (scope.kind !== 'account' || !db || !isCurrentScope() || !plan.id || plan.id === 'new') return;
    const database = db;
    if (!plan.details.startDate) {
      toast({ title: "Start Date Required", description: "You must set a Start Date to backfill history.", variant: "destructive" });
      return;
    }

    const symbols = equitySymbols(plan.details);
    if (symbols.length === 0) {
      toast({ title: "No tickers", description: "You need at least one investment with a ticker to backfill prices.", variant: "destructive" });
      return;
    }

    setIsBackfilling(true);
    try {
      const functions = getFunctions();
      const fetchHistoricalPrices = httpsCallable(functions, 'fetch_historical_prices');

      toast({ title: "Fetching Data...", description: "Downloading historical month-end prices from Yahoo Finance." });

      const res = await fetchHistoricalPrices({ symbols, startDate: plan.details.startDate });
      const data = res.data as { success: boolean, prices?: Record<string, Record<string, number>>, message?: string };

      if (!data.success || !data.prices) {
        throw new Error(data.message || "Failed to fetch prices");
      }

      let snapshotsCreated = 0;
      let datesSkipped = 0;
      const { doc, setDoc } = await import('firebase/firestore');

      for (const [date, priceMap] of Object.entries(data.prices)) {
        if (!isCurrentScope()) return;
        const timestamp = new Date(`${date}T00:00:00Z`);
        const details = reconstructPortfolio(plan.details, priceMap);
        if (!details || !Number.isFinite(timestamp.getTime()) || timestamp.toISOString().slice(0, 10) !== date) {
          datesSkipped++;
          continue;
        }
        const historyRef = doc(database, 'users', scope.uid, 'plans', plan.id, 'history', `reconstruction-${date}`);
        await setDoc(historyRef, { timestamp, planType: plan.planType, details, historySource: 'reconstructed' });
        snapshotsCreated++;
      }

      if (!isCurrentScope()) return;
      toast({
        title: snapshotsCreated ? 'Historical Estimates Saved' : 'No Complete Historical Prices',
        description: `${snapshotsCreated} estimates saved from current holdings. ${datesSkipped} dates skipped for incomplete price data.`,
      });
      setHistoryRevision(revision => revision + 1);

    } catch (e) {
      console.error(e);
      if (isCurrentScope()) toast({ title: "Backfill Failed", description: String(e), variant: "destructive" });
    } finally {
      if (isCurrentScope()) setIsBackfilling(false);
    }
  };

  if (comparison) return <ContributionComparison context={comparison} onExit={() => {
    setComparison(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }}/>;

  const linkedGoals = plans.filter(p => p.membership !== 'variant' &&
    (p.planType === 'savings' || p.planType === 'college' || p.planType === 'house') &&
    (p.details.linkedPortfolioIds?.includes(plan.id) || (p.details as { linkedPortfolioId?: string }).linkedPortfolioId === plan.id));

  return (
    <main className="flex flex-col gap-6">
      <PlanSelector planType="rebalance" currentPlanId={planId || null} basePath="/tactical-allocation" />
      <div className="m-1">
        <Card className="bg-card border border-border rounded-sm">
          <CardHeader className="space-y-1 pb-4 border-b border-white/10">
            <CardTitle as="h1" className="text-2xl font-display font-semibold text-foreground">
              Portfolio
            </CardTitle>
            <CardDescription className="text-muted-foreground font-light text-sm">
              Compare your growth path and holdings. Changes stay in this draft until you save.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-0 flex-[1_1_16rem]"><PlanNameField value={plan.planName} onChange={handleChange}/></div>
              <Button ref={trigger} disabled={blocked || saving || isRefreshing || isSnapshotting || isBackfilling || settingsLoading}
                className="min-h-11 h-auto max-w-full whitespace-normal px-4 py-2 font-sans text-sm normal-case tracking-normal"
                onClick={() => setComparison(contributionContext(plan, plans, settingsError ? null : settings))}>
                Compare a deposit
              </Button>
            </div>
            {settingsError && <p role="alert" className="text-sm text-warning">Household settings unavailable. Comparisons use this account alone.</p>}

            {linkedGoals.length > 0 && <p className="text-sm text-muted-foreground">Linked goals · {linkedGoals.map(g => g.planName).join(', ')}. Review shared funding on the dashboard.</p>}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField label="Opening balance ($)" name="initialPrincipal" value={d.initialPrincipal ?? ''} onChange={handleChange}/>
              <FormField label="Monthly deposit ($)" name="monthlyContribution" value={d.monthlyContribution ?? ''} onChange={handleChange}/>
              <FormField label="Annual growth assumption (%)" name="targetAnnualReturn" value={d.targetAnnualReturn == null ? '' : Number((100 * d.targetAnnualReturn).toFixed(6))} onChange={handleChange}/>
              <label className="grid gap-2 text-sm">Opening date
                <input type="date" name="startDate" value={d.startDate || ''} onChange={handleChange} className="min-w-0 min-h-11 rounded border border-input bg-secondary p-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary min-h-11 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"/>
              </label>
              {!d.startDate && <FormField label="Elapsed months" name="monthsElapsed" value={d.monthsElapsed ?? ''} onChange={handleChange}/>}
              <p className="self-center text-sm text-muted-foreground">The opening month is month zero. Clear the date to enter elapsed months directly.</p>
            </div>
            <PortfolioReview result={results}/>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <h3 className="col-span-full font-display text-lg">Allocation assumptions</h3>
              <FormField label="Cash target (%)" name="cashTarget" value={d.cashTarget == null ? '' : Number((100 * d.cashTarget).toFixed(6))} placeholder="Current cash share" onChange={handleChange}/>
              <FormField label="Cash floor ($)" name="cashFloor" value={d.cashFloor ?? 0} onChange={handleChange}/>
              <FormField label="Speculative limit (%)" name="speculativeCap" value={Number((100 * (d.speculativeCap ?? defaultSpeculativeCap)).toFixed(6))} onChange={handleChange}/>
              <p className="col-span-full text-sm text-muted-foreground">The limit applies to all crypto and speculative holdings together as a share of investments. The sample limit is editable. Cash reserves stay at a 100% cash target.</p>
              {d.portfolioPurpose !== 'Cash Reserve' && <>
                <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={!!d.useVixOverlay}
                  onChange={e => setPlan({ ...plan, details: { ...d, useVixOverlay: e.target.checked } })}/>Compare a VIX scenario</label>
                {d.useVixOverlay && <>
                  <FormField label="VIX index level (^VIX)" name="mockVix" value={d.mockVix ?? ''} onChange={handleChange}/>
                  <p className="text-sm text-muted-foreground">Use the index level only. The VIXY share price uses a different scale. VIX 20 is neutral. Higher levels lower target cash and lower levels raise it, by at most five percentage points and subject to the cash floor. Deposits stay fixed.</p>
                </>}
              </>}
            </div>

            <details className="border-t border-white/15 pt-2">
              <summary className="min-h-11 cursor-pointer py-2 text-primary">Policy for new deposits</summary>
              <p className="mb-3 text-sm text-muted-foreground">{d.contributionPolicy
                ? 'These class targets apply to new deposits. The holding targets above still measure existing positions.'
                : 'Targets follow the holdings above until you edit them. The starting band is two percentage points.'} Save the portfolio to keep your policy.</p>
              <ContributionPolicyFields policy={d.contributionPolicy ?? contributionAccount(plan).policy}
                onChange={contributionPolicy => setPlan({ ...plan, details: { ...d, contributionPolicy } })}/>
              {d.contributionPolicy && <Button variant="outline" onClick={() => {
                const details = { ...d };
                delete details.contributionPolicy;
                setPlan({ ...plan, details });
              }}>Follow holding targets</Button>}
            </details>

            <div className="grid md:grid-cols-3 gap-4 border-t border-white/10 pt-4">
              <div className="col-span-1 md:col-span-3">
                <h3 className="text-sm font-sans text-muted-foreground mb-2 border-b border-white/10 pb-2">Account Configuration</h3>
              </div>

              <FormField
                label="Institution (e.g. Schwab, Fidelity)"
                name="institution" type="text"
                value={plan.details.institution || ''}
                onChange={handleChange}
                placeholder="Institution Name"
              />

              <div className="flex flex-col gap-1.5">
                <label id="portfolio-tax-label" className="text-sm font-sans text-muted-foreground">Tax Type</label>
                <Select value={plan.details.taxType || 'unknown'} onValueChange={(val) => handleSelectChange('taxType', val)}>
                  <SelectTrigger aria-labelledby="portfolio-tax-label" className="bg-secondary border-input text-foreground min-h-11 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <SelectValue placeholder="Select Tax Type" />
                  </SelectTrigger>
                  <SelectContent className="bg-secondary border-input text-foreground">
                    <SelectItem value="unknown" disabled>Choose account type</SelectItem>
                    <SelectItem value="529">529 education</SelectItem>
                    <SelectItem value="taxable">Taxable Brokerage</SelectItem>
                    <SelectItem value="preTax">Pre-Tax (Traditional 401k/IRA)</SelectItem>
                    <SelectItem value="postTax">Post-Tax (Roth 401k/IRA)</SelectItem>
                    <SelectItem value="crypto">Crypto / Alternative</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label id="portfolio-purpose-label" className="text-sm font-sans text-muted-foreground">Portfolio Purpose</label>
                <Select value={plan.details.portfolioPurpose || 'Core Wealth'} onValueChange={(val) => handleSelectChange('portfolioPurpose', val)}>
                  <SelectTrigger aria-labelledby="portfolio-purpose-label" className="bg-secondary border-input text-foreground min-h-11 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <SelectValue placeholder="Select Purpose" />
                  </SelectTrigger>
                  <SelectContent className="bg-secondary border-input text-foreground">
                    <SelectItem value="Core Wealth">Core Wealth (Retirement)</SelectItem>
                    <SelectItem value="Play Money">Play Money (Speculative)</SelectItem>
                    <SelectItem value="Cash Reserve">Cash Reserve (Liquidity)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 justify-between items-end border-b border-white/10 pb-2">
                <h3 className="text-sm font-sans text-muted-foreground">Current Asset Holdings</h3>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={refreshPrices} disabled={isDemoMode || isRefreshing || !equitySymbols(plan.details).length} className="flex items-center gap-1 text-sm border-primary/40 text-primary hover:bg-primary/10 font-sans">
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh Live Prices
                  </Button>
                  <Button variant="outline" size="sm" onClick={addAsset} className="flex items-center gap-1 text-sm border-input text-foreground hover:bg-white/10 font-sans">
                    <Plus className="w-3.5 h-3.5" /> Add Asset
                  </Button>
                </div>
              </div>
              {quoteStatus && <p role="status" className="text-sm text-primary">{quoteStatus}</p>}
              <p className="text-sm text-muted-foreground">Holdings replace flat balances. Enter targets as a share of investments excluding cash. Auto divides the remainder equally within the speculative limit. Use a USD pair for crypto quotes.</p>
              {plan.details.assets && plan.details.assets.length > 0 && (
                <div className="space-y-3">
                  {plan.details.assets.map((asset, index) => (
                    <div key={asset.id} className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-7 gap-3 items-end bg-secondary p-3 rounded-sm border border-white/10 text-foreground">
                      <div className="flex min-w-0 flex-col gap-1">
                        <label className="text-sm font-sans text-muted-foreground">Ticker</label>
                        <input aria-label={'Ticker for holding ' + (index + 1)} type="text" value={asset.symbol} onChange={(e) => handleAssetChange(asset.id, 'symbol', e.target.value)} className="min-h-11 min-w-0 border border-input p-2 rounded text-base bg-secondary text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary uppercase focus:border-primary" placeholder="SPY" />
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <label className="text-sm font-sans text-muted-foreground">Type</label>
                        <select aria-label={'Asset class for holding ' + (index + 1)} value={asset.type} onChange={(e) => handleAssetChange(asset.id, 'type', e.target.value)} className="min-h-11 min-w-0 border border-input p-2 rounded text-base bg-secondary text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus:border-primary">
                          <option value="equity">Equity</option>
                          <option value="bond">Bond</option>
                          <option value="crypto">Crypto</option>
                          <option value="cash">Cash</option>
                        </select>
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <label className="text-sm font-sans text-muted-foreground">Price ($)</label>
                        <input aria-label={'Price for holding ' + (index + 1)} type="number" inputMode="decimal" step="any" value={asset.price} onChange={(e) => handleAssetChange(asset.id, 'price', Number(e.target.value))} className="min-h-11 min-w-0 border border-input p-2 rounded text-base bg-secondary text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus:border-primary" />
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <label className="text-sm font-sans text-muted-foreground">Quantity</label>
                        <input aria-label={'Quantity for holding ' + (index + 1)} type="number" inputMode="decimal" step="any" value={asset.shares} onChange={(e) => handleAssetChange(asset.id, 'shares', Number(e.target.value))} className="min-h-11 min-w-0 border border-input p-2 rounded text-base bg-secondary text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus:border-primary" />
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        {asset.type !== 'cash' && (
                          <>
                            <label className="text-sm font-sans text-muted-foreground">Risk Tier</label>
                            <select aria-label={'Risk tier for holding ' + (index + 1)}
                              disabled={asset.type === 'crypto'} value={asset.type === 'crypto' ? 'speculative' : asset.riskTier || 'core'}
                              onChange={(e) => handleAssetChange(asset.id, 'riskTier', e.target.value)}
                              className="min-h-11 min-w-0 border border-input p-2 rounded text-base bg-secondary text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus:border-primary"
                            >
                              <option value="core">Core</option>
                              <option value="growth">Growth</option>
                              <option value="speculative">Speculative</option>
                            </select>
                          </>
                        )}
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        {asset.type !== 'cash' && (
                          <>
                            <label className="text-sm font-sans text-muted-foreground">Target % (Opt)</label>
                            <input aria-label={'Target weight for holding ' + (index + 1)}
                              type="number" inputMode="decimal" step="any"
                              value={asset.targetAllocation !== undefined && !isNaN(asset.targetAllocation) ? Number((asset.targetAllocation * 100).toFixed(6)) : ''}
                              onChange={(e) => handleAssetChange(asset.id, 'targetAllocation', e.target.value ? Number(e.target.value) / 100 : '')}
                              className="min-h-11 min-w-0 border border-input p-2 rounded text-base bg-secondary text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus:border-primary"
                              placeholder="Auto"
                            />
                          </>
                        )}
                      </div>
                      <div className="flex items-center pb-1">
                        <Button aria-label="Remove holding" variant="ghost" size="icon" onClick={() => removeAsset(asset.id)} className="text-error hover:text-error hover:bg-rose-500/10">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}

                </div>
              )}

              {(!plan.details.assets || plan.details.assets.length === 0) && (
                <div className="grid md:grid-cols-2 gap-4 mt-4 bg-secondary p-4 rounded-lg border-dashed border-2">
                  <FormField
                    label="Current cash ($)"
                    name="currentCash"
                    value={plan.details.currentCash}
                    onChange={handleChange}
                    placeholder="50000"
                  />
                  <FormField
                    label="Current investments ($)"
                    name="currentEquity"
                    value={plan.details.currentEquity}
                    onChange={handleChange}
                    placeholder="100000"
                  />
                </div>
              )}
            </div>

          </CardContent>
          <CardFooter className="bg-secondary border-t border-white/10 py-4">
            <div className="flex w-full flex-wrap gap-2 items-center justify-between">
              <div className="space-y-1 text-sm text-muted-foreground">
                {blocked ? [...results.errors, ...(policyError ? [policyError] : [])].map(message => <p key={message} className="text-warning">{message}</p>) :
                  <p>Current value · {results.amounts.total.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="flex flex-col items-end">
                  <Button
                    onClick={handleSnapshot}
                    disabled={scope.kind !== 'account' || isSnapshotting || isDraftDirty || blocked || plan.id === 'new'}
                    variant="outline"
                    className="border-input text-foreground hover:bg-white/10 font-sans text-sm flex items-center gap-2"
                  >
                    <Camera className={`w-3.5 h-3.5 ${isSnapshotting ? 'animate-pulse text-primary' : ''}`} />
                    {isSnapshotting ? "Saving..." : "Save Daily Snapshot"}
                  </Button>
                </div>
                <div className="flex flex-col items-end">
                  <Button
                    onClick={handleBackfill}
                    disabled={scope.kind !== 'account' || isBackfilling || isDraftDirty || blocked || plan.id === 'new' || !plan.details.startDate}
                    variant="outline"
                    className="border-primary/40 text-primary hover:bg-primary/10 font-sans text-sm flex items-center gap-2"
                  >
                    <History className={`w-3.5 h-3.5 ${isBackfilling ? 'animate-spin' : ''}`} />
                    {isBackfilling ? "Fetching..." : "Backfill History"}
                  </Button>
                </div>
                <div className="flex flex-col items-end">
                  <Button
                    onClick={handleSave}
                    disabled={saving || isDemoMode || blocked}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground font-sans text-sm font-semibold"
                  >
                    {saving ? "Saving..." : (plan.id === 'new' ? 'Save Plan' : 'Update portfolio')}
                  </Button>
                </div>
              </div>
            </div>
            {error && <p role="alert" className="text-error text-sm mt-2">{error}</p>}
          </CardFooter>
        </Card>
      </div>

      <div className="m-1">
        <Card className="bg-card border border-border rounded-sm overflow-hidden relative">
          <CardContent className="space-y-6 pt-6">
            {scope.kind === 'account' && <details>
              <summary className="cursor-pointer text-primary">Explore option quotes separately</summary>
              <LiveOptionsScanner/>
            </details>}
            <div className="border-t border-white/10 pt-6 mt-6">
              <h3 className="text-sm font-sans text-primary mb-2">Project Long-Term</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Start an independent projection using this balance and growth assumption.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  variant="outline"
                  className="w-full sm:w-auto border-primary/40 text-primary hover:bg-primary/10 text-sm font-sans"
                  disabled={blocked} onClick={() => navigate(`/savings?plan=new&balance=${results.amounts.total}&returnRate=${plan.details.targetAnnualReturn}`)}
                >
                  Convert to Savings Plan
                </Button>
                <Button
                  variant="outline"
                  className="w-full sm:w-auto border-input text-foreground hover:bg-white/10 text-sm font-sans"
                  disabled={blocked} onClick={() => navigate(`/income?plan=new&balance=${results.amounts.total}&returnRate=${plan.details.targetAnnualReturn}`)}
                >
                  Convert to Income Plan
                </Button>
              </div>
            </div>

          </CardContent>
        </Card>
      </div>

      <HistoryTracker planId={plan.id} revision={historyRevision} />
    </main>
  );
}
