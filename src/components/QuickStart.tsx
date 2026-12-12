'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, ChevronDown, TrendingUp } from 'lucide-react';
import { usePlans } from '@/contexts/PlansContext';
import type { useFinanceScope } from '@/contexts/FinanceScope';
import { db } from '@/lib/firebase/clientApp';
import { createStartingPlans, StartingPlansConflict } from '@/lib/firebase/createStartingPlans';
import { goals, guestKey, previewStart, readGuestStart, startingDefaults, type StartingPoint } from '@/lib/startingPoint';
import type { GlobalSettings, IncomeChartData } from '@/types/chart';
import { Button } from '@/components/ui/button';
import { plannerPaths, planHref } from '@/hooks/usePlanNavigation';
import { MoneyInput, annualMoney, moneyFormatter as usd } from '@/components/MoneyInput';

const money = (n: number) => usd.format(n);
const caption = 'text-[11px] uppercase tracking-[.15em] font-display text-zinc-400';
const field = 'min-w-0 w-full rounded-sm border border-input px-3 py-2 text-base min-h-11 tabular-nums focus:border-primary';

function Growth({ rows, alternate, opening }: { rows: IncomeChartData[]; alternate: IncomeChartData[]; opening: number }) {
  const id = useId().replaceAll(':', '');
  const max = Math.max(1, opening, ...alternate.map(p => p.balance));
  const path = (series: IncomeChartData[]) => [opening, ...series.map(p => p.balance)]
    .map((n, i) => (i === 0 ? 'M' : 'L') + (i * 400 / series.length) + ' ' + (132 - 122 * n / max)).join(' ');
  return <div className="my-4">
    <svg viewBox="0 0 400 140" className="w-full" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#D4AF37" stopOpacity=".38"/><stop offset="1" stopColor="#D4AF37" stopOpacity=".02"/>
      </linearGradient></defs>
      {[12, 52, 92, 132].map(y => <path key={y} d={'M0 ' + y + 'h400'} stroke="#ffffff20" strokeDasharray="3 5"/>)}
      <path d={path(rows) + ' L400 132 H0 Z'} fill={'url(#' + id + ')'}/>
      <path d={path(alternate)} stroke="#96d7ce" strokeWidth="2" strokeDasharray="5 4" fill="none"/>
      <path d={path(rows)} stroke="#e5be50" strokeWidth="2.5" fill="none"/>
    </svg>
    <div className="flex justify-between text-xs text-zinc-400">
      <span>Today · {money(opening)}</span><span>In {rows.length} {rows.length === 1 ? 'year' : 'years'}</span>
    </div>
  </div>;
}

export function QuickStart({ settings, onDone, finance }: { settings: GlobalSettings; onDone?: () => void; finance: ReturnType<typeof useFinanceScope> }) {
  const { guestStart, setGuestStart, acceptSavedPlan } = usePlans();
  // Track the page lifetime. A successful snapshot may remove this form before the transaction resolves.
  const { scope, isCurrentScope } = finance;
  const router = useRouter();
  const [input, setInput] = useState(() => guestStart ?? startingDefaults(settings));
  const [frequency, setFrequency] = useState(input.frequency);
  const incomeDisplay = input.income === '' ? '' : Number(input.income) *
    (frequency === input.frequency ? 1 : frequency === 'monthly' ? 1 / 12 : 12);
  const [importable, setImportable] = useState(false);
  const [imported, setImported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<StartingPlansConflict | null>(null);
  const pending = useRef(false);
  const account = scope.kind === 'account';
  useEffect(() => {
    if (account) {
      try { setImportable(!!sessionStorage.getItem(guestKey)); } catch { /* Browser storage is optional. */ }
    }
  }, [account]);

  const example = !input.income.trim();
  let problem = '';
  let result: ReturnType<typeof previewStart> | undefined;
  try { result = previewStart(example ? { ...input, income: input.frequency === 'annual' ? '90000' : '7500' } : input, new Date()); }
  catch (err) { problem = err instanceof Error ? err.message : 'Check your estimates.'; }

  function change(patch: Partial<StartingPoint>) {
    setInput(prev => ({ ...prev, ...patch }));
    if (!conflict) setError('');
  }
  function numberField(key: Exclude<keyof StartingPoint, 'targets' | 'frequency'>, label: string, placeholder?: string) {
    const Field = key === 'spending' || key === 'balance' ? MoneyInput : 'input';
    return <label className="block min-w-0 space-y-1.5 text-sm text-zinc-200">{label}
      <Field type="number" step="any" inputMode="decimal" className={field} value={input[key]} placeholder={placeholder}
        onChange={e => change({ [key]: e.target.value })}/>
    </label>;
  }
  async function save() {
    if (!result || example || conflict || pending.current || !isCurrentScope()) return;
    pending.current = true;
    setBusy(true);
    try {
      if (scope.kind === 'guest') {
        // Keep the selected period when it represents exactly the same pay in whole cents.
        // Otherwise keep the source amount, never the rounded text from the field.
        const monthly = result.pay.details.income / 12;
        const exact = Number.isSafeInteger(monthly * 100) && monthly * 12 === result.pay.details.income;
        setGuestStart(frequency === 'monthly' && exact ? { ...input, frequency, income: String(monthly) } : input);
      }
      else if (scope.kind === 'account' && db) {
        await createStartingPlans(db, scope.uid, result.plans, isCurrentScope);
        if (!isCurrentScope()) return;
        result.plans.forEach(acceptSavedPlan);
        if (imported) {
          try { sessionStorage.removeItem(guestKey); } catch { /* Already saved. */ }
        }
      } else throw new Error('Wait for your profile to load and try again.');
      if (onDone) onDone();
      else router.push('/dashboard');
    } catch (err) {
      if (!isCurrentScope()) return;
      if (err instanceof StartingPlansConflict) setConflict(err);
      pending.current = false;
      setBusy(false);
      setError(err instanceof StartingPlansConflict ? err.message : account ? 'Could not create your plans. Your estimates are still here. Check your connection and retry.'
        : 'Allow tab storage to keep this preview, or continue exploring here.');
    }
  }
  const initial = result?.rows[0];
  const extra = result ? result.extra - result.pay.details.saveRate : 0;
  return <section className="mb-8" aria-label="Quick start">
    <p className={caption}>Quick start</p>
    <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">What could your income build?</h1>
    <p className="mt-2 text-sm text-zinc-400">Start with a rough estimate. You can refine each number as you go.</p>
    {importable && !imported && <Button className="mt-3 whitespace-normal" variant="outline" onClick={() => {
      const guest = readGuestStart();
      if (guest) { setInput(guest.input); setFrequency(guest.input.frequency); setImported(true); }
      else setImportable(false);
    }}>Review guest estimates from this tab</Button>}
    <div className="mt-5 grid min-w-0 overflow-hidden rounded-md border border-deco-gold/30 bg-card lg:grid-cols-[1fr_1.05fr]">
      <fieldset disabled={busy} className="min-w-0 space-y-5 p-5 sm:p-7">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="start-income" className="font-semibold">Gross pay</label>
            <div className="flex rounded-sm border border-white/15 p-0.5">
              {(['annual', 'monthly'] as const).map(f => <button key={f} type="button" aria-pressed={frequency === f}
                className={'min-h-11 px-3 py-1 text-sm capitalize ' + (frequency === f ? 'bg-white/15 text-white' : 'text-zinc-400')}
                onClick={() => setFrequency(f)}>{f}</button>)}
            </div>
          </div>
          <div className="relative">
            <span className="absolute left-4 top-3 text-xl text-deco-gold">$</span>
            <MoneyInput key={frequency} id="start-income" type="number" inputMode="decimal" min="0" step="any" value={incomeDisplay}
              onChange={e => change({ income: frequency === 'monthly' ? annualMoney(e.target.value) : e.target.value, frequency: 'annual' })} placeholder={frequency === 'annual' ? '90,000' : '7,500'}
              className={field + ' py-3 pl-9 text-xl font-medium'}/>
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="start-rate" className="text-sm">Share saved for retirement</label>
            <div className="flex items-center gap-1 text-sm"><input id="start-rate" type="number" min="0" max="100" step="any"
              className="w-20 rounded-sm border border-white/20 px-2 py-1 text-right" value={input.saving}
              onChange={e => change({ saving: e.target.value })}/>%</div>
          </div>
          <input aria-label="Adjust savings rate" type="range" min="0" max={Math.max(30, Number(input.saving))} step="1"
            value={input.saving || 0} onChange={e => change({ saving: e.target.value })} className="mt-3 w-full accent-deco-gold"/>
        </div>
        {result && <div className="rounded-sm border border-deco-gold/25 bg-deco-gold/5 px-3 py-2 text-sm lg:hidden">
          <p className="text-zinc-300">{example ? 'Example · ' : ''}At age {input.retireAt} before tax</p>
          <p className="font-semibold text-deco-gold">{money(result.last.conservativeIncome / 12)}/mo
            {extra > 0 && <span className="font-normal text-teal-200"> · {money(result.end.conservativeIncome / 12)} at {Number((100 * result.extra).toFixed(2))}% saved</span>}
          </p>
        </div>}
        <div className="space-y-3">
          <p className="text-sm">What else matters to you? <span className="text-zinc-400">Optional</span></p>
          <div className="flex flex-wrap gap-2">
            {goals.map(({ key, label }) => {
              const chosen = input.targets[key] !== undefined;
              return <button key={key} aria-pressed={chosen} className={'flex items-center gap-1 rounded-full border px-3 py-2 text-xs ' +
                (chosen ? 'border-deco-gold bg-deco-gold/10 text-deco-gold' : 'border-white/20 hover:border-white/50')}
                onClick={() => {
                  const targets = { ...input.targets };
                  if (chosen) delete targets[key]; else targets[key] = '';
                  change({ targets });
                }}>{chosen && <Check size={13}/>}{label}</button>;
            })}
          </div>
          {goals.map(({ key, label, unit }) => input.targets[key] !== undefined && <label key={key} className="block space-y-1 text-xs">
            {label} ($ {unit})<MoneyInput className={field} type="number" inputMode="decimal" step="any" value={input.targets[key]}
              placeholder="Choose an amount later" onChange={e => change({ targets: { ...input.targets, [key]: e.target.value } })}/>
          </label>)}
        </div>
        {numberField('spending', 'Monthly spending including housing ($)', 'Optional · leave blank if unsure')}
        <details className="group border-t border-white/10 pt-3">
          <summary className="flex cursor-pointer items-center justify-between text-sm text-deco-gold">
            Adjust assumptions <ChevronDown size={16} className="group-open:rotate-180"/>
          </summary>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {numberField('age', 'Age now')}{numberField('retireAt', 'Retire at')}
            {numberField('growth', 'Annual return (%)')}{numberField('draw', 'Withdrawal (%)')}
            {numberField('balance', 'Starting balance ($)')}{numberField('taxes', 'Flat pay tax (%)')}
          </div>
        </details>
      </fieldset>
      <div className="flex min-w-0 flex-col justify-between gap-5 border-t border-deco-gold/25 bg-gradient-to-br from-[#222118] to-[#101414] p-5 sm:p-7 lg:border-l lg:border-t-0">
        {problem && <p role="alert" className="text-amber-300">{problem}</p>}
        {result && initial && <div aria-live="polite">
          <p className={caption}>{example ? 'Example · ' + money(initial.income) + ' a year' : 'Your estimate'} · Age {input.retireAt}</p>
          <h2 className="mt-2 font-display text-4xl font-semibold text-deco-gold">{money(result.last.conservativeIncome / 12)}
            <span className="text-lg font-normal text-zinc-300"> / month</span></h2>
          <p className="mt-1 text-sm text-zinc-300">Initial retirement income before tax</p>
          <Growth rows={result.rows} alternate={result.alternate} opening={result.pay.details.balance}/>
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-1"><span>Saving {money(initial.netContribution / 12)}/mo</span><strong className="text-deco-gold">{money(result.last.balance)}</strong></div>
            {extra > 0 && <div className="flex flex-wrap justify-between gap-1 text-teal-200"><span>Saving {money(result.alternate[0].netContribution / 12)}/mo</span><strong>{money(result.end.balance)}</strong></div>}
            {extra > 0 && <p className="flex gap-2 border-t border-white/10 pt-3 text-zinc-200">
              <TrendingUp className="shrink-0 text-teal-200" size={18}/>
              Saving {Number((100 * extra).toFixed(2))} percentage points more could add {money((result.end.conservativeIncome - result.last.conservativeIncome) / 12)}/mo in retirement.
            </p>}
            {result.needs.map(n => <p key={n.name}>{n.name} needs {money(n.required)}/mo{n.retirement
              ? ' · ' + money(Math.max(0, n.required - initial.netContribution / 12)) + '/mo gap' : ' from a zero balance at 0% return'}.</p>)}
            {input.spending !== '' && <p>After estimated tax, savings and bills · {money(initial.takeHome / 12 - Number(input.spending))}/mo</p>}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-zinc-400">Ages {input.age}–{input.retireAt} · {input.growth}% annual return · {input.draw}% withdrawal · {input.taxes}% flat tax after pre-tax saving. Pay stays level. Future dollars, before inflation. Goal targets don’t move money.</p>
        </div>}
        <div>
          {error && <p role="alert" className="mb-3 text-amber-300">{error}</p>}
          {conflict ? <Button asChild className="w-full">
            <a href={conflict.existingPlan && conflict.existingPlan.planType !== 'inheritance'
              ? planHref(plannerPaths[conflict.existingPlan.planType], '', conflict.existingPlan.id) : '/'}>
              {conflict.existingPlan ? 'Open existing plan' : 'Reload My Plans'}
            </a>
          </Button> : <Button className="w-full bg-deco-gold text-slate-950" disabled={busy || example || !result} onClick={save}>
            {busy ? 'Saving…' : account ? 'Create my dashboard' : guestStart ? 'Update preview' : 'Preview my dashboard'} <ArrowRight className="ml-2" size={16}/>
          </Button>}
          <p className="mt-2 text-xs text-zinc-400">{account
            ? 'Saves editable plans and includes them in your household.'
            : 'Kept in this tab only. You can clear the preview anytime.'}</p>
        </div>
      </div>
    </div>
  </section>;
}
