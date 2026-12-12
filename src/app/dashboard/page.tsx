"use client"

import { useMemo } from "react";

import { usePlans } from "@/contexts/PlansContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useMasterCalculations } from "@/hooks/useMasterCalculations";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { NextDollarRecommendations } from "@/components/NextDollarRecommendations";
import { 
  AreaChart, Area, 
  BarChart, Bar, 
  PieChart, Pie, Cell, 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend 
} from 'recharts';
import { ArrowRight, TrendingUp, DollarSign, PieChart as PieIcon, Settings as SettingsIcon, ArrowUpRight } from 'lucide-react';
const COLORS = ['#D4AF37', '#C5A059', '#F9E596', '#7D6A33', '#B89745'];

const formatCurrency = (value: number) => {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `$${(value / 1000).toFixed(0)}k`;
  return `$${value}`;
};

export default function DashboardPage() {
  const router = useRouter();

  const { plans, loading: plansLoading, error: plansError } = usePlans();
  const { settings, loading: settingsLoading, error: settingsError } = useSettings();
  const { calculateMasterData } = useMasterCalculations();

  const masterData = useMemo(() => {
    if (!settings || !plans.length) return null;
    return calculateMasterData(plans, settings);
  }, [plans, settings, calculateMasterData]);

  if (plansLoading || settingsLoading) {
    return (
      <main className="max-w-6xl mx-auto p-12 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 mx-auto border-2 border-deco-gold border-t-transparent rounded-full animate-spin" />
          <p className="font-display uppercase tracking-widest text-xs text-deco-gold">Loading Master Dashboard...</p>
        </div>
      </main>
    );
  }

  if (plansError || settingsError) return <main role="alert">{plansError || settingsError}</main>;

  if (plans.length === 0) {
    return (
      <main className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8">
        <Card className="text-center py-12 bg-slate-900 border border-deco-gold/30">
          <CardHeader>
            <CardTitle className="text-2xl font-display uppercase tracking-widest text-deco-gold">Welcome to Tophat</CardTitle>
            <CardDescription className="text-sm mt-2 text-muted-foreground">
              To view your holistic financial picture, start by creating your first plan or completing the onboarding wizard.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center gap-4">
            <Button onClick={() => router.push('/onboarding')} className="bg-deco-gold hover:bg-deco-brass text-slate-950 font-display uppercase tracking-wider text-xs font-semibold">
              Start Onboarding <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button onClick={() => router.push('/settings')} variant="outline" className="border-deco-gold/40 text-deco-gold font-display uppercase tracking-wider text-xs">
              Configure Settings
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!masterData) {
    return <main className="p-8">Loading dashboard...</main>;
  }

  const { waterfall, totalAssets, trajectory } = masterData;
  const allocations = masterData.allocations.filter(a => a.value > 0);

  const { selected, issues } = masterData;
  const observed = selected.budget?.details.useGlobalSettings === false && selected.budget.details.monthlyTakeHome !== undefined;
  const grossM = (observed ? waterfall.takeHome : waterfall.grossIncome) / 12;
  const taxesM = waterfall.taxes / 12;
  const expensesM = waterfall.annualCoreBudget / 12;
  const savingsM = (waterfall.preTaxSavings + waterfall.postTaxSavings) / 12;
  const surplusM = waterfall.netCashFlow / 12;

  const bottomOfExpenses = grossM - taxesM - expensesM;

  const cashFlowData: { name: string; value: [number, number]; fill: string }[] = [
    { name: observed ? 'Net pay' : 'Income', value: [0, grossM], fill: '#D4AF37' },
    { name: 'Taxes', value: [grossM - taxesM, grossM], fill: '#7D6A33' },
    { name: 'Expenses', value: [bottomOfExpenses, grossM - taxesM], fill: '#C5A059' },
    { name: 'Savings', value: [bottomOfExpenses - savingsM, bottomOfExpenses], fill: '#F9E596' }
  ];

  if (surplusM > 0) {
    cashFlowData.push({ name: 'Surplus', value: [0, surplusM], fill: '#B89745' });
  }

  return (
    <main className="max-w-7xl mx-auto space-y-6 bg-deco-pattern min-h-screen">
      <Card>
        <CardHeader>
          <CardTitle>Household preview</CardTitle>
          <CardDescription>
            {selected.income.length} income plans · {selected.portfolios.length} portfolios · {selected.savings.length + selected.college.length} goals.
            {' '}Budget — {selected.budget?.planName ?? 'None'}. Home — {selected.house?.planName ?? 'None'}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {issues.map(issue => <p className="text-amber-300" key={issue}>{issue}</p>)}
          <Button variant="outline" onClick={() => router.push('/settings')}>
            <SettingsIcon className="mr-2 h-4 w-4" /> Choose household plans
          </Button>
        </CardContent>
      </Card>

      {/* KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card onClick={() => router.push('/tactical-allocation')} className="bg-card hover:bg-white/5 border-deco-gold/20 cursor-pointer transition-all group relative">
          <ArrowUpRight className="absolute top-3 right-3 h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-deco-gold/10 text-deco-gold rounded-sm border border-deco-gold/30">
              <DollarSign className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-display uppercase tracking-widest text-muted-foreground flex items-center gap-1">Assets and home equity</p>
              <h2 className="text-3xl font-bold text-foreground">${Math.round(totalAssets).toLocaleString()}</h2>
            </div>
          </CardContent>
        </Card>
        
        <Card onClick={() => router.push('/budget')} className="bg-card hover:bg-white/5 border-deco-gold/20 cursor-pointer transition-all group relative">
          <ArrowUpRight className="absolute top-3 right-3 h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-deco-gold/10 text-deco-gold rounded-sm border border-deco-gold/30">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-display uppercase tracking-widest text-muted-foreground flex items-center gap-1">Payroll savings rate</p>
              <h2 className="text-3xl font-bold text-foreground">
                {waterfall.grossIncome > 0
                  ? Math.round(((waterfall.preTaxSavings + waterfall.postTaxSavings) / waterfall.grossIncome) * 100) + '%'
                  : '—'}
              </h2>
            </div>
          </CardContent>
        </Card>

        <Card onClick={() => router.push('/tactical-allocation')} className="bg-card hover:bg-white/5 border-deco-gold/20 cursor-pointer transition-all group relative">
          <ArrowUpRight className="absolute top-3 right-3 h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-deco-gold/10 text-deco-gold rounded-sm border border-deco-gold/30">
              <PieIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-display uppercase tracking-widest text-muted-foreground flex items-center gap-1">Annual Net Cash Flow</p>
              <h2 className="text-3xl font-bold text-foreground">${Math.round(waterfall.netCashFlow).toLocaleString()}</h2>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid Option 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Projected assets and equity (Spans 2 columns) */}
        <Card onClick={() => router.push('/tactical-allocation')} className="lg:col-span-2 shadow-sm cursor-pointer hover:shadow-md transition-all group relative">
          <ArrowUpRight className="absolute top-4 right-4 h-5 w-5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Projected assets and equity</span>
            </CardTitle>
            <CardDescription>Annual estimates assume payroll savings stop at retirement and exclude future spending from accounts.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trajectory} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorSav" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.1}/>
                    </linearGradient>
                    <linearGradient id="colorCol" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F9E596" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#F9E596" stopOpacity={0.1}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#333" />
                  <XAxis dataKey="age" tickFormatter={(val) => `Age ${val}`} stroke="#888" fontSize={12} />
                  <YAxis tickFormatter={formatCurrency} stroke="#888" fontSize={12} />
                  <Tooltip 
                    formatter={(value: number) => `$${Math.round(value).toLocaleString()}`}
                    labelFormatter={(label) => `Age ${label}`}
                    contentStyle={{ borderRadius: '0.125rem', border: '1px solid #D4AF37', backgroundColor: '#0A0A0A', color: '#fff' }}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="totalNetWorth" name="Assets and equity" stroke="#D4AF37" fill="url(#colorSav)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6 flex flex-col">
          {/* Current Asset Allocation */}
          <Card onClick={() => router.push('/tactical-allocation')} className="flex-1 shadow-sm flex flex-col cursor-pointer hover:shadow-md transition-all group relative">
            <ArrowUpRight className="absolute top-4 right-4 h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
            <CardHeader>
              <CardTitle>Asset Allocation</CardTitle>
              <CardDescription>Positive balances only. Negative equity is included in the total.</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 min-h-[250px]">
              {allocations.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={allocations}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {allocations.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => `$${Math.round(value).toLocaleString()}`} />
                    <Legend verticalAlign="bottom" wrapperStyle={{ paddingTop: '20px' }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400">
                  No assets tracked yet.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Cash Flow Summary */}
          <Card onClick={() => router.push('/budget')} className="flex-1 shadow-sm flex flex-col cursor-pointer hover:shadow-md transition-all group relative">
            <ArrowUpRight className="absolute top-4 right-4 h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
            <CardHeader>
              <CardTitle>Monthly Cash Flow</CardTitle>
              <CardDescription>Income vs Destinations</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 min-h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" />
                  <YAxis tickFormatter={formatCurrency} fontSize={12} />
                  <Tooltip formatter={(value: number | number[]) => `$${Math.round(Array.isArray(value) ? value[1] - value[0] : value).toLocaleString()}`} cursor={{fill: 'transparent'}} />
                  
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {cashFlowData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

      </div>

      <div className="mt-8">
        <NextDollarRecommendations />
      </div>
    </main>
  );
}
