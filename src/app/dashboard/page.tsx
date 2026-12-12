'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePlans } from '@/contexts/PlansContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { nextDollarContext } from '@/lib/nextDollarContext';
import { todayDate } from '@/lib/calculations/college';
import { HouseholdChanges } from '@/components/HouseholdChanges';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { QuickStart } from '@/components/QuickStart';
import { canStart, goals } from '@/lib/startingPoint';
import { includedPlans } from '@/lib/dashboardPlans';
import { HouseholdIncomeChoices } from '@/components/HouseholdIncomeChoices';
import { GoalShares } from '@/components/GoalShares';
import { plannerPaths, planHref } from '@/hooks/usePlanNavigation';
import type { Plan } from '@/types/chart';
import { AreaChart, Area, ReferenceDot, ReferenceLine, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { ArrowUpRight, Settings as SettingsIcon } from 'lucide-react';

const COLORS = ['#D4AF37', '#88CABC', '#A2B9DB', '#BB8D57', '#B89745'];
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const money = (value: number) => Number.isFinite(value) ? currency.format(value) : '—';
const formatCurrency = (value: number) => '$' + value.toLocaleString('en-US', { notation: 'compact' });
const caption = 'font-display text-[11px] uppercase tracking-[.15em] text-zinc-400';
const panel = 'min-w-0 rounded-sm border border-white/15 bg-card p-5';
const action = 'inline-flex items-center gap-1 text-sm text-deco-gold hover:underline';
function open(plan: Plan) {
  return plan.planType === 'inheritance' ? '/' : planHref(plannerPaths[plan.planType], '', plan.id);
}

export default function DashboardPage() {
  const router = useRouter();
  const finance = useFinanceScope();
  const { plans, loading, error, guestStart, setGuestStart, isDemoMode } = usePlans();
  const { settings, loading: waiting, error: settingsError } = useSettings();
  const { calculateMasterData } = useMasterCalculations();
  const [editing, setEditing] = useState(false);

  if (loading || waiting) return <main role="status">Loading household…</main>;
  if (error || !settings) return <main role="alert">{error || settingsError || 'Settings unavailable.'}</main>;
  if (editing || (!isDemoMode && !settings.commitments?.some(r => r?.status === 'active') && canStart(plans, settings))) {
    return <main>
      {settingsError && <p role="alert">{settingsError}</p>}
      {editing && <Button variant="link" onClick={() => setEditing(false)}>Cancel changes</Button>}
      {!settingsError && <QuickStart finance={finance} settings={settings} onDone={() => setEditing(false)}/>}
      <Link href="/" className={action}>Open individual planners <ArrowUpRight size={15}/></Link>
    </main>;
  }

  const asOf = todayDate();
  const data = calculateMasterData(plans, settings, asOf)!;
  const { waterfall, totalAssets, trajectory, selected, manual, issues } = data;
  const nextFacts = nextDollarContext(data, plans, settings, asOf);
  const allocations = data.allocations.filter(a => a.value > 0);
  const year = new Date().getFullYear();
  const { retirement, milestone, openingPoint } = data;
  const projected = milestone && milestone.year > year ? milestone : null;
  const assetPoint = projected ?? openingPoint;
  const source = selected.income[0];
  const known = data.incomeKnown;
  const billed = !!selected.budget && data.transfers.rows.some(row => row.status !== 'attribution');
  const available = includedPlans(selected);
  const priorities = goals.filter(g => source?.details.priorities?.includes(g.key) &&
    !selected.savings.some(plan => plan.details.priority === g.key || (g.key === 'retirement' && plan.details.goalType === 'income_stream')));
  const budgetUrl = selected.budget ? open(selected.budget) : '/budget?plan=new&from=dashboard';
  const monthly = (v: number) => money(v / 12);
  const savings = waterfall.preTaxSavings + waterfall.postTaxSavings;
  const steps = [
    ...priorities.map(g => ({ label: 'Set a target for ' + g.label.toLowerCase(), href: '/savings?plan=new&priority=' + g.key })),
    ...(!source && !manual ? [{ label: 'Add income', href: '/income?plan=new' }] : []),
    ...(!billed ? [{ label: 'Add monthly spending', href: budgetUrl }] : []),
    ...(source?.details.householdEstimate ? [{ label: 'Enter individual jobs', href: '/income?plan=new&from=dashboard' }] : []),
    ...(source && selected.income.length === 1 && !priorities.some(g => g.key === 'retirement') &&
      !selected.savings.some(p => p.details.goalType === 'income_stream')
      ? [{ label: 'Set a retirement target', href: '/savings?plan=new&priority=retirement' }] : []),
    ...(!selected.savings.length && !priorities.length ? [{ label: 'Set a savings goal', href: '/savings?plan=new' }] : []),
    ...(!selected.portfolios.length ? [{ label: 'Add your accounts', href: '/tactical-allocation?plan=new' }] : []),
    ...(!selected.college.length ? [{ label: 'Plan for college', href: '/college?plan=new' }] : []),
    ...(!selected.house ? [{ label: 'Add an owned home', href: '/house?plan=new' }] : [])
  ];
  const statedGoals = data.goalResults;

  return (
    <main className="mx-auto min-h-screen max-w-7xl space-y-5 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className={caption}>{guestStart ? 'Guest preview · this tab only' : 'Household preview'}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Your financial picture</h1></div>
        <div className="flex flex-wrap gap-2">
          {guestStart ? <>
            <Button onClick={() => setEditing(true)}>Edit estimates</Button>
            <Button variant="outline" onClick={() => {
              if (window.confirm('Clear this tab’s estimates and start over?')) setGuestStart(null);
            }}>Clear preview</Button>
          </> : <Button variant="outline" asChild><Link href="/settings"><SettingsIcon className="mr-2 h-4 w-4"/>Choose plans</Link></Button>}
        </div>
      </header>
      {guestStart && <p className="text-sm text-zinc-400">Explore any tool below. Edit estimates here to change your preview. After signing into an empty account you can review these estimates and choose to save them.</p>}
      {settingsError && <p role="alert" className="text-amber-300">{settingsError}</p>}
      {!isDemoMode && !guestStart && <HouseholdIncomeChoices
        key={finance.scope.key + JSON.stringify([settings, plans])}
        plans={plans} selected={selected} settings={settings} disabled={!!settingsError}/>}
      <section className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className={panel + ' border-deco-gold/30 bg-gradient-to-br from-[#242218] to-[#101414]'}>
          <p className={caption}>{retirement ? 'Initial retirement income · gross' :
            projected ? 'Assets and equity in ' + projected.year : 'Assets and equity today'}</p>
          <h2 className="my-2 break-words font-display text-3xl font-semibold text-deco-gold sm:text-4xl">
            {retirement ? monthly(retirement.end.conservativeIncome) : milestone || data.allocations.length ? money(assetPoint.totalNetWorth) : '—'}
            {retirement && <span className="text-base text-zinc-300"> / month</span>}</h2>
          {retirement ? <>
            <p className="text-sm text-zinc-200">{retirement.end.year === year
              ? money(retirement.end.balance) + ' today. No further payroll deposits are projected.'
              : money(retirement.end.balance) + ' projected in ' + retirement.end.year + ' with ' + monthly(retirement.first.netContribution) + '/mo in initial employee savings.'}</p>
            <p className="mt-2 text-xs text-zinc-400">From {retirement.pay.planName}{retirement.originalIncome !== null && ' with scheduled household changes'}. Excludes home equity and other accounts.</p>
            {retirement.originalIncome !== null && monthly(retirement.originalIncome) !== monthly(retirement.end.conservativeIncome) &&
              <p className="mt-2 text-sm text-teal-200">{monthly(retirement.originalIncome)}/mo before scheduled changes.</p>}
            {retirement.gap !== null && <p className="mt-4 text-sm text-teal-200">{money(retirement.gap)}/mo additional saving to match your retirement goal under these assumptions.</p>}
            <Link className={action + ' mt-5'} href={open(retirement.pay)}>Explore your income <ArrowUpRight size={16}/></Link>
          </> : <>
            {(milestone || data.allocations.length > 0) && <p className="text-sm text-zinc-200">
              {money(assetPoint.savingsBalance)} in financial assets{selected.house && ' and ' + money(assetPoint.homeEquity) + ' in home equity'}.
            </p>}
            {projected && <p className="mt-2 text-sm text-zinc-300">From {money(totalAssets)} today through the last projected paycheck.</p>}
            {!!selected.portfolios.length && <p className="mt-2 text-xs text-zinc-400">Selected portfolios supply the starting balance. Retirement income depends on which assets you plan to use.</p>}
            {selected.income.map(job => <Link key={job.id} className={action + ' mt-3 mr-4'} href={open(job)}>
              Explore {job.planName} <ArrowUpRight size={16}/></Link>)}
          </>}
        </div>
        <div className={panel}>
          <div className="flex flex-wrap justify-between gap-2"><h2 className="font-display text-lg">Monthly cash flow</h2>
            <Link href={budgetUrl} className={action}>{selected.budget ? 'Edit budget' : 'Add spending'} <ArrowUpRight size={16}/></Link></div>
          <p className="my-2 text-xs text-zinc-400">{known ? data.incomeSource : 'Income still needed'}</p>
          <dl className="divide-y divide-white/10 text-sm">
            {[
              ...(!manual && known ? [['Gross pay', monthly(waterfall.grossIncome)], ['Estimated tax', monthly(waterfall.taxes)], ['Payroll savings', monthly(savings)]] : []),
              ['Take-home pay', known ? monthly(waterfall.takeHome) : '—'],
              ['Spending', billed ? monthly(waterfall.annualCoreBudget - data.bank * 12) : 'Add bills'],
              ...(data.bank ? [['Household commitments', money(data.bank)]] : []),
              ['After spending', billed && known ? monthly(waterfall.netCashFlow) : '—']
            ].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2 py-1.5 last:text-deco-gold"><dt>{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}
          </dl>
          {data.transfers.attributed.length > 0 && <details className="mt-3 text-sm text-zinc-300">
            <summary className="cursor-pointer">Payroll already reflected in take-home pay</summary>
            {data.transfers.attributed.map(transfer => <p className="mt-1" key={transfer.id}>
              {transfer.name} · {money(transfer.monthlyAmount ?? 0)}/mo excluded from bills
            </p>)}
          </details>}
        </div>
      </section>
      {steps.length > 0 && <section className={panel}>
        <h2 className="font-display text-lg">Build out your picture</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {steps.map(step => <Link key={step.href} className={action + ' rounded-sm border border-white/15 px-3 py-2 hover:bg-white/5'} href={step.href}>{step.label} <ArrowUpRight size={14}/></Link>)}
        </div>
      </section>}
      {!!statedGoals.length && <section className={panel}>
        <h2 className="font-display text-lg">Your targets</h2>
        <p className="mt-1 text-sm text-zinc-300">These requirements reflect scheduled household changes. Other existing funding is confirmed in Next Dollar.</p>
        {statedGoals.map(({ plan, required, error, opening, projected, months }) => <div key={plan.id} className="mt-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link className={action} href={open(plan)}>{plan.planName}</Link>
            <span className="text-sm">{error || (required === null ? 'Due now' : money(required) + '/mo required')}</span>
          </div>
          {opening != null && projected != null && <details className="mt-1 text-sm">
            <summary className="cursor-pointer text-zinc-300">Why this number?</summary>
            <p className="mt-1 text-zinc-300">{money(opening)} {plan.details.linkedPortfolioIds?.length ? 'from assigned account shares at each account’s rate' : 'from the goal’s opening balance'} projects to {money(projected)} in {months} months including scheduled changes. New deposits use the goal’s return assumption. No withdrawal costs are modeled.</p>
          </details>}
        </div>)}
        {!!selected.funding.length && <GoalShares key={finance.scope.key + JSON.stringify(selected.funding)}
          sources={selected.funding} disabled={!!settingsError || isDemoMode || !!guestStart}/>}
      </section>}
      <section className={panel}>
        <h2 className="font-display text-lg">What’s included</h2>
        <div className="my-2 flex flex-wrap gap-x-5 gap-y-2">
          {available.map(p => <Link key={p.id} href={open(p)} className={action}>{p.planName}<ArrowUpRight size={14}/></Link>)}
        </div>
        {issues.map(issue => <p className="mt-1 text-sm text-amber-200" key={issue}>{issue}</p>)}
      </section>
      {(totalAssets !== 0 || trajectory.some(p => p.totalNetWorth !== 0)) && <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Projected assets and equity (Spans 2 columns) */}
        <Card onClick={() => router.push('/tactical-allocation')} className="lg:col-span-2 shadow-sm cursor-pointer hover:shadow-md transition-all group relative">
          <ArrowUpRight className="absolute top-4 right-4 h-5 w-5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity text-deco-gold" />
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Projected assets and equity</span>
            </CardTitle>
            <CardDescription>Each job’s deposits stop at its own retirement date. Existing balances continue to earn the modeled return. Only scheduled withdrawals are included.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={[openingPoint, ...trajectory]} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorSav" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.1}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#333" />
                  <XAxis dataKey="year" stroke="#888" fontSize={12} />
                  <YAxis tickFormatter={formatCurrency} stroke="#888" fontSize={12} />
                  <Tooltip
                    formatter={money}
                    labelFormatter={(label) => label === year ? 'Today' : String(label)}
                    contentStyle={{ borderRadius: '0.125rem', border: '1px solid #D4AF37', backgroundColor: '#0A0A0A', color: '#fff' }}
                  />
                  {projected && <ReferenceLine x={projected.year} stroke="#88CABC" strokeDasharray="4 4"
                    label={{ value: String(projected.year), position: 'insideTopRight', fill: '#88CABC', fontSize: 12 }}/>}
                  {projected && <ReferenceDot x={projected.year} y={projected.totalNetWorth} r={5} fill="#88CABC" stroke="#101414" isFront />}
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
              <CardDescription>{money(totalAssets)} including equity. Only positive balances appear below.</CardDescription>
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

        </div>

      </div>}

      <div className="mt-8">
        {settingsError ? <p role="alert">Next Dollar needs current settings. Reload to check your household inputs.</p> :
          <HouseholdChanges key={finance.scope.key + JSON.stringify([settings, plans, asOf])} facts={nextFacts}
            plans={plans} settings={settings} baseline={data} readOnly={isDemoMode || !!guestStart}/>}
      </div>
    </main>
  );
}
