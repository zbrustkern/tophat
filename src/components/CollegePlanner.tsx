'use client';

import { useRef, useState } from 'react';
import type { CollegeDetails, CollegePlan } from '@/types/chart';
import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from '@/contexts/PlansContext';
import { useSettings } from '@/contexts/SettingsContext';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { usePlanEditorNavigation } from '@/hooks/usePlanEditorNavigation';
import { calculateCollegeData, normalizeCollegeDetails, resolveCollegeInputs, todayDate } from '@/lib/calculations/college';
import { CollegeChart } from '@/components/CollegeChart';
import { PlanSelector } from '@/components/PlanSelector';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 4 });
const card = 'min-w-0 rounded-sm border border-deco-gold/25 bg-card/90 shadow-lg';
const caption = 'font-display text-xs uppercase tracking-widest text-muted-foreground';
const goldButton = 'bg-deco-gold text-slate-950 hover:bg-deco-brass';
const dateLabel = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

type Result = ReturnType<typeof calculateCollegeData>;
type NumericKey = 'childAge' | 'collegeAge' | 'currentBalance' | 'returnRate' | 'monthlyContribution' | 'targetAmount' | 'tuitionInflationRate';

function newCollegePlan(): CollegePlan {
  return {
    id: 'new', planName: 'New College Plan', planType: 'college', lastUpdated: new Date(),
    details: {
      calculationMode: 'goal', childAge: 0, collegeAge: 18, currentBalance: 0, returnRate: 0.07,
      targetAmount: 100000, monthlyContribution: 500, useGlobalSettings: false, targetDollarBasis: 'enrollment'
    }
  };
}

function AmountField({ name, label, value, onChange, disabled = false, scale = 1 }: {
  name: NumericKey; label: string; value?: number; onChange: (key: NumericKey, value: number) => void;
  disabled?: boolean; scale?: number;
}) {
  const display = value !== undefined && Number.isFinite(value) ? Number((value * scale).toPrecision(15)) : '';
  return <div className="grid min-w-0 gap-1.5">
    <Label htmlFor={name} className="text-sm">{label}</Label>
    <Input id={name} name={name} type="number" step="any" disabled={disabled} value={display}
      onChange={e => onChange(name, e.target.value === '' ? NaN : e.target.valueAsNumber / scale)} />
  </div>;
}

function ComparisonTable({ base, other, start, changed }: { base: Result; other: Result; start: CollegePlan; changed: CollegePlan }) {
  const reverse = start.details.calculationMode === 'contribution';
  const rows: { label: string; a: number | null; b: number | null; format: (n: number) => string }[] = [];
  function row(label: string, a: number | null, b: number | null, format = currency.format) { rows.push({ label, a, b, format }); }
  row(reverse ? 'Required monthly deposit' : 'Monthly deposit', reverse ? base.requiredMonthlyContribution : base.plannedMonthlyContribution,
    reverse ? other.requiredMonthlyContribution : other.plannedMonthlyContribution);
  row('Balance at enrollment', base.enrollmentBalance, other.enrollmentBalance);
  if (reverse || base.projectedTarget !== other.projectedTarget) row('Target at enrollment', base.projectedTarget, other.projectedTarget);
  if (reverse) {
    row('Planned monthly deposit', base.plannedMonthlyContribution, other.plannedMonthlyContribution);
    row('Monthly funding gap', base.monthlyGap, other.monthlyGap);
  }
  if (base.shortfall || other.shortfall) row('Shortfall with planned deposits', base.shortfall, other.shortfall);
  if (start.details.returnRate !== changed.details.returnRate) {
    rows.push({ label: 'Annual return', a: start.details.returnRate, b: changed.details.returnRate, format: percent.format });
  }
  if (start.details.currentBalance !== changed.details.currentBalance) row('Opening balance', start.details.currentBalance, changed.details.currentBalance);
  if (start.details.tuitionInflationRate !== changed.details.tuitionInflationRate) {
    rows.push({ label: 'Tuition inflation', a: start.details.tuitionInflationRate ?? 0.05,
      b: changed.details.tuitionInflationRate ?? 0.05, format: percent.format });
  }
  return <table className="w-full table-fixed text-left text-xs leading-snug sm:text-sm">
    <caption className="sr-only">Starting point and what-if outcomes at enrollment</caption>
    <thead className="text-muted-foreground"><tr>
      <th className="w-[34%] py-2 pr-1 font-normal" scope="col">Measure</th>
      {['Starting point', 'What if', 'Change'].map(h => <th className="px-1 text-right font-normal" key={h} scope="col">{h}</th>)}
    </tr></thead>
    <tbody>{rows.map(({ label, a, b, format }) => {
      const delta = a !== null && b !== null ? b - a : null;
      const sign = delta === null || format(Math.abs(delta)) === format(0) ? '' : delta > 0 ? '+' : '−';
      return <tr key={label} className="border-t border-white/10">
        <th scope="row" className="py-3 pr-2 font-medium">{label}</th>
        <td className="break-words px-1 text-right tabular-nums">{a === null ? 'Due now' : format(a)}</td>
        <td className="break-words px-1 text-right tabular-nums">{b === null ? 'Due now' : format(b)}</td>
        <td className="break-words px-1 text-right font-semibold tabular-nums text-deco-gold">{delta === null ? '—'
          : format === percent.format ? `${sign}${Number((Math.abs(delta) * 100).toFixed(4))} pp` : sign + format(Math.abs(delta))}</td>
      </tr>;
    })}</tbody>
  </table>;
}

interface Comparison {
  start: CollegePlan;
  draft: CollegePlan;
  base: Result;
  sourceSignature: string;
}

export default function CollegePlanner({ planId }: { planId: string | null }) {
  const { plans, isDemoMode } = usePlans();
  const { settings } = useSettings();
  const { user } = useAuth();
  const { savePlan, loading } = usePlanManagement<CollegePlan>();
  const saved = plans.find((p): p is CollegePlan => p.id === planId && p.planType === 'college');
  const [initial] = useState(() => saved ?? newCollegePlan());
  const [edits, setEdits] = useState<CollegePlan | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [showResult, setShowResult] = useState(Boolean(saved));
  const savePending = useRef(false);
  const [saveError, setSaveError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [scenarioName, setScenarioName] = useState('');
  const { openSavedPlan } = usePlanEditorNavigation(Boolean(edits || comparison));
  const ordinary = edits ?? saved ?? initial;
  const active = comparison?.draft ?? ordinary;
  const d = normalizeCollegeDetails(active.details);
  const today = todayDate();
  const resolved = resolveCollegeInputs(active, settings, plans, today);
  const result = calculateCollegeData(active, settings, plans, today);
  const reverse = d.calculationMode === 'contribution';
  const lastPoint = result.chartData[result.chartData.length - 1];
  const maySave = !!user && !isDemoMode;
  const portfolios = plans.filter(p => p.planType === 'rebalance' && p.membership !== 'variant');
  const signature = (source: CollegePlan, date: string) => JSON.stringify([
    resolveCollegeInputs(source, settings, plans, date), saved?.details, saved?.planName
  ]);
  const stale = comparison && comparison.sourceSignature !== signature(ordinary, today);

  function change(next: CollegePlan) {
    setSaveError('');
    setSaveNotice('');
    if (comparison) setComparison({ ...comparison, draft: next });
    else setEdits(next);
  }

  function patch(details: Partial<CollegeDetails>) {
    change({ ...active, details: { ...d, ...details } });
  }

  function beginComparison(source: CollegePlan) {
    const { inputs } = resolveCollegeInputs(source, settings, plans, today);
    const base = calculateCollegeData(source, settings, plans, today);
    if (base.error) return;
    const start = {
      ...source,
      details: {
        ...normalizeCollegeDetails(source.details), currentBalance: inputs.openingBalance, returnRate: inputs.annualReturn,
        useGlobalSettings: false, linkedPortfolioIds: [], targetDollarBasis: inputs.targetDollarBasis,
        tuitionInflationRate: inputs.tuitionInflation, projectionDate: inputs.asOfDate
      }
    };
    setSaveError('');
    setSaveNotice('');
    setScenarioName(source.planName + ' — What if');
    setComparison({ start, draft: start, base, sourceSignature: signature(source, today) });
    setShowResult(true);
  }

  function reset() {
    if (!comparison) return;
    setComparison({ ...comparison, draft: comparison.start });
    setScenarioName(comparison.start.planName + ' — What if');
    setSaveError('');
  }

  function exit() {
    if (!window.confirm('Exit comparison and discard this local test?')) return;
    setComparison(null);
    setSaveError('');
    setSaveNotice('');
  }

  function refreshComparison() {
    if (!window.confirm('Discard this test and start again with the latest plan and assumptions?')) return;
    const source = saved ?? ordinary;
    if (calculateCollegeData(source, settings, plans, today).error) {
      setSaveError('The latest inputs need review. Exit comparison to update them.');
      return;
    }
    if (saved) setEdits(null);
    beginComparison(source);
  }

  async function persist(asScenario: boolean) {
    if (savePending.current || loading || !maySave || result.error || Boolean(comparison) !== asScenario) return;
    const name = (asScenario ? scenarioName : ordinary.planName).trim();
    if (!name) { setSaveError('Enter a plan name before saving.'); return; }
    setSaveError('');
    setSaveNotice('');
    savePending.current = true;
    const record: CollegePlan = asScenario ? {
      ...active, id: 'new', planName: name, membership: 'variant',
      ...(ordinary.id !== 'new' ? { sourcePlanId: ordinary.id } : {})
    } : { ...ordinary, planName: name };
    try {
      const stored = await savePlan(record);
      if (asScenario || ordinary.id === 'new') {
        openSavedPlan(stored);
      } else {
        savePending.current = false;
        setEdits(null);
        setSaveNotice('Plan updated.');
      }
    } catch (error) {
      savePending.current = false;
      setSaveError(error instanceof Error ? error.message : 'Could not save. Your inputs are still here.');
    }
  }

  const numberField = (name: NumericKey, label: string, value = d[name], disabled = false, scale = 1) =>
    <AmountField name={name} label={label} value={value} disabled={disabled || loading}
      scale={scale} onChange={(key, n) => patch({ [key]: n })} />;

  return <main className="mx-auto w-full max-w-6xl pb-8">
    <PlanSelector planType="college" currentPlanId={planId} basePath="/college" />
    <header className="mb-5 border-b border-deco-gold/30 pb-5">
      <h1 className="font-display text-3xl font-semibold tracking-wide text-deco-gold sm:text-4xl">College Savings Planner</h1>
      <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">Project your 529 balance at enrollment or find the monthly deposit needed for a target.</p>
    </header>

    {comparison && <section className="mb-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-deco-gold bg-deco-gold/10 p-4">
      <div><h2 className="font-display text-lg font-semibold">Try a change</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your starting point is fixed. This unsaved test ends when you leave.</p></div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={reset} disabled={loading}>Reset</Button>
        <Button variant="outline" onClick={exit} disabled={loading}>Exit comparison</Button>
      </div>
    </section>}
    {stale && <div role="status" className="mb-4 rounded-sm border border-deco-gold/40 p-4 text-sm">
      <p>The source plan, date or linked assumptions changed. This comparison still uses its starting values.</p>
      <Button variant="link" className="mt-1 h-auto px-0" onClick={refreshComparison} disabled={loading}>Restart with latest inputs</Button>
    </div>}

    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className={card}>
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl font-semibold">{comparison ? 'What-if inputs' : 'Plan inputs'}</h2>
        </div>
        <fieldset disabled={loading} className="min-w-0 space-y-5 p-5">
          {!comparison && <div className="grid gap-1.5"><Label htmlFor="college-plan-name">Plan name</Label>
            <Input id="college-plan-name" value={active.planName} onChange={e => change({ ...active, planName: e.target.value })} /></div>}
          {!comparison && <div className="grid grid-cols-2 gap-2" role="group" aria-label="College calculation">
            {([['goal', 'Project balance'], ['contribution', 'Find required deposit']] as const).map(([mode, label]) =>
              <Button type="button" key={mode} variant={d.calculationMode === mode ? 'default' : 'outline'}
                className="h-auto min-h-10 whitespace-normal px-2 py-2 text-[11px]" aria-pressed={d.calculationMode === mode}
                onClick={() => patch({ calculationMode: mode })}>{label}</Button>)}
          </div>}
          <div className="grid grid-cols-2 gap-3">
            {numberField('childAge', 'Child’s current age', d.childAge, !!comparison)}
            {numberField('collegeAge', 'Enrollment age', d.collegeAge, !!comparison)}
          </div>
          {numberField('monthlyContribution', reverse ? 'Already planned monthly deposit ($)' : 'Monthly deposit ($)', d.monthlyContribution ?? 0)}
          {numberField('currentBalance', resolved.linksAvailable ? 'Linked opening balance ($)' : 'Manual opening balance ($)',
            resolved.inputs.openingBalance, resolved.linksAvailable)}
          {numberField('returnRate', 'Annual effective return (%)', resolved.inputs.annualReturn,
            !comparison && d.useGlobalSettings !== false && !!settings, 100)}
          {!comparison && <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={d.useGlobalSettings !== false} onChange={e => patch({ useGlobalSettings: e.target.checked })} />
            Use household return assumption</label>}
          <div className="space-y-3 border-t border-white/10 pt-4">
            {numberField('targetAmount', 'Enrollment savings target ($)')}
            <div className="grid gap-1.5"><Label htmlFor="targetBasis">Target dollar basis</Label>
              <select id="targetBasis" className="h-10 w-full rounded-sm border px-2.5 text-sm" value={d.targetDollarBasis ?? 'today'}
                disabled={!!comparison} onChange={e => patch({ targetDollarBasis: e.target.value as CollegeDetails['targetDollarBasis'] })}>
                <option value="enrollment">Enrollment-year dollars</option><option value="today">Today’s dollars</option>
              </select>
            </div>
            {(d.targetDollarBasis ?? 'today') === 'today' && numberField('tuitionInflationRate', 'Annual tuition inflation (%)', d.tuitionInflationRate ?? 0.05, false, 100)}
          </div>
          {!comparison && (portfolios.length > 0 || !!d.linkedPortfolioIds?.length) && <details className="border-t border-white/10 pt-4 text-sm">
            <summary className="cursor-pointer text-deco-gold">Linked portfolios ({d.linkedPortfolioIds?.length ?? 0})</summary>
                <p className="text-xs text-zinc-300">This standalone estimate uses the full linked balance and the goal’s return. The dashboard applies account shares, restrictions and account growth rates.</p>
            <div className="mt-3 space-y-2">
              {portfolios.map(p => <label key={p.id} className="flex items-center gap-2"><input type="checkbox"
                checked={d.linkedPortfolioIds?.includes(p.id) ?? false} onChange={e => patch({
                  linkedPortfolioIds: e.target.checked ? [...(d.linkedPortfolioIds ?? []), p.id] : d.linkedPortfolioIds?.filter(id => id !== p.id)
                })} />{p.planName}</label>)}
              {!!d.linkedPortfolioIds?.length && <Button variant="link" className="h-auto px-0" onClick={() => patch({ linkedPortfolioIds: [] })}>Use manual balance</Button>}
            </div>
          </details>}
          {(comparison?.base.warnings ?? result.warnings).map(w => <p key={w} className="text-xs leading-relaxed text-muted-foreground">{w}</p>)}
          {!comparison && <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
            <Button className={goldButton} onClick={() => setShowResult(true)}>Calculate</Button>
            {maySave && <Button variant="outline" disabled={!!result.error} onClick={() => persist(false)}>
              {loading ? 'Saving…' : ordinary.id === 'new' ? 'Save plan' : 'Update plan'}</Button>}
            {!maySave && <p className="w-full text-xs text-muted-foreground">{isDemoMode ? 'Demo plans can be explored locally.' : 'Sign in to save a plan. Guests can calculate and compare.'}</p>}
          </div>}
        </fieldset>
      </section>

      <section className={card} aria-label="Enrollment results">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl font-semibold">{comparison ? 'Compare at enrollment' : 'At enrollment'}</h2>
        </div>
        <div className="space-y-5 p-5">
          {result.error && <p role="alert" className="text-sm text-amber-300">{result.error}</p>}
          {!result.error && !showResult && <p className="text-sm text-muted-foreground">Choose Calculate to see your enrollment projection.</p>}
          {!result.error && showResult && <>
            <div className="space-y-2">
              <p className={caption}>{reverse ? 'Required monthly deposit' : 'Balance at enrollment'}</p>
              <p aria-live="polite" className="break-words font-display text-4xl font-semibold tracking-tight text-deco-gold sm:text-5xl">
                {reverse && result.requiredMonthlyContribution === null ? 'Due now' : currency.format(reverse ? result.requiredMonthlyContribution! : result.enrollmentBalance)}
              </p>
              <p className="text-sm text-muted-foreground">Age {d.collegeAge} · {dateLabel(lastPoint.date!)} · Before tuition withdrawals</p>
            </div>
            {comparison ? <ComparisonTable base={comparison.base} other={result} start={comparison.start} changed={comparison.draft} /> :
              <div className="space-y-1 border-l-2 border-deco-gold/50 pl-3 text-sm">
                {reverse && <p>Balance with required deposits <strong>{currency.format(result.enrollmentBalance)}</strong></p>}
                {reverse && result.monthlyGap !== null && <p>Additional monthly deposit needed <strong>{currency.format(result.monthlyGap)}</strong></p>}
                <p>Enrollment target <strong>{currency.format(result.projectedTarget)}</strong></p>
                <p>Shortfall with planned deposits <strong>{currency.format(result.shortfall)}</strong></p>
              </div>}
            {reverse && result.requiredMonthlyContribution === null && <p role="status" className="text-sm text-amber-300">
              Enrollment is today. The immediate funding gap is {currency.format(result.shortfall)}.</p>}
            <CollegeChart chartData={result.chartData} startingData={comparison?.base.chartData} />
            <p className="text-xs text-muted-foreground">From {dateLabel(resolved.inputs.asOfDate)}. Growth is applied monthly before each month-end deposit.</p>
            {!comparison && <Button className={goldButton} onClick={() => beginComparison(ordinary)} disabled={loading}>Try a change</Button>}
          </>}
          {comparison && maySave && <div className="grid gap-2 border-t border-white/10 pt-4">
            <Label htmlFor="scenarioName">Separate scenario name</Label>
            <Input id="scenarioName" value={scenarioName} disabled={loading} onChange={e => setScenarioName(e.target.value)} />
            <p className="text-xs text-muted-foreground">A saved scenario gets its own library entry and stays outside household totals.</p>
            <Button className="justify-self-start" variant="outline" disabled={loading || !!result.error}
              onClick={() => persist(true)}>{loading ? 'Saving…' : 'Save as separate scenario'}</Button>
          </div>}
          {saveError && <p role="alert" className="rounded-sm border border-amber-400/40 p-3 text-sm text-amber-300">{saveError} Your draft is available to retry.</p>}
          {saveNotice && <p role="status" className="text-sm">{saveNotice}</p>}
        </div>
      </section>
    </div>
  </main>;
}
