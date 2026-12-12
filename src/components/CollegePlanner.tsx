'use client';

import { useEffect, useRef, useState } from 'react';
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
const card = 'min-w-0 rounded-sm border border-border bg-card';
const caption = 'font-display text-xs uppercase tracking-widest text-muted-foreground';
function difference(delta: number, period: string) {
  if (Math.abs(delta) < .005) return `No change ${period}`;
  return `${currency.format(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'} ${period}`;
}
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
    <Input id={name} name={name} type="number" inputMode="decimal" step="any" disabled={disabled} value={display}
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
  return <div className="college-detail"><table className="w-full table-fixed text-left text-sm leading-snug">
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
        <td data-heading="Starting point" className="break-words px-1 text-right tabular-nums">{a === null ? 'Due now' : format(a)}</td>
        <td data-heading="What if" className="break-words px-1 text-right tabular-nums">{b === null ? 'Due now' : format(b)}</td>
        <td data-heading="Change" className="break-words px-1 text-right font-semibold tabular-nums text-deco-gold">{delta === null ? '—'
          : format === percent.format ? `${sign}${Number((Math.abs(delta) * 100).toFixed(4))} pp` : sign + format(Math.abs(delta))}</td>
      </tr>;
    })}</tbody>
  </table></div>;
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
  const comparing = !!comparison;
  const summary = useRef<HTMLElement>(null);
  const tryButton = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (comparing) {
      summary.current?.focus({ preventScroll: true });
      summary.current?.scrollIntoView?.({ block: 'start' });
    } else if (returning.current) {
      tryButton.current?.focus();
      returning.current = false;
    }
  }, [comparing]);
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
    returning.current = true;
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

  const excess = result.enrollmentBalance - result.projectedTarget;
  const baseMonthly = comparison?.base.calculatedMonthlyContribution ?? 0;
  const rangeMax = Math.max(1000, Math.ceil(baseMonthly / 500) * 1000, Math.ceil(result.plannedMonthlyContribution));
  const dueNow = reverse && result.requiredMonthlyContribution === null;

  return <main className="mx-auto w-full max-w-6xl pb-8 [overflow-wrap:anywhere]">
    <PlanSelector planType="college" currentPlanId={planId} basePath="/college" />
    <header className="mb-3">
      <h1 className="font-display text-2xl font-semibold sm:text-3xl">{comparison ? 'College · Try a change' : 'College Savings Planner'}</h1>
      {!comparison && <p className="mt-1 text-sm text-muted-foreground">Estimate your balance at enrollment or find the monthly deposit needed for a target.</p>}
    </header>

    {comparison && <section aria-label="College comparison" ref={summary} tabIndex={-1}
      className={card + ' mb-4 scroll-mt-20 border-t-2 border-t-deco-brass p-[min(1rem,4vw)] text-sm tabular-nums [overflow-wrap:anywhere] sm:p-6'}>
      <div className="grid items-center gap-4 md:grid-cols-2 md:gap-8">
        <div aria-live="polite" aria-atomic="true">
          {result.error ? <p role="alert" className="text-error">{result.error}</p> : <>
            <h2 className="flex items-center gap-2 text-muted-foreground">
              <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true" className="shrink-0 text-deco-brass">
                <path fill="none" stroke="currentColor" d="M17 19 2 10V7h5V4h5V1h10v3h5v3h5v3L17 19ZM17 19 7 7m10 12L12 4m5 15V1m0 18 5-15m-5 15L27 7"/>
              </svg>
              {reverse ? 'Required monthly deposit' : 'Estimated at age ' + d.collegeAge}
            </h2>
            <p className="my-1 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
              {dueNow ? 'Due now' : currency.format(reverse ? result.calculatedMonthlyContribution : result.enrollmentBalance)}
            </p>
            <p className="text-base font-medium">{dueNow ? currency.format(result.shortfall) + ' needed now' :
              reverse ? difference(result.calculatedMonthlyContribution - baseMonthly, 'each month') :
                difference(result.enrollmentBalance - comparison.base.enrollmentBalance, 'at enrollment')}</p>
            <p className="mt-1 text-muted-foreground">Age {d.collegeAge} · {dateLabel(lastPoint.date!)} · Enrollment-year dollars</p>
          </>}
        </div>
        <div className="min-w-0">
          {reverse ? numberField('targetAmount', 'Enrollment savings target ($)') :
            numberField('monthlyContribution', 'Monthly deposit ($)', d.monthlyContribution ?? 0)}
          {!reverse && <input type="range" className="block h-11 w-full cursor-pointer" aria-label="Adjust monthly deposit"
            min={0} max={rangeMax} step="any" disabled={loading || !!result.error}
            value={result.plannedMonthlyContribution}
            onChange={e => patch({ monthlyContribution: Math.round(e.target.valueAsNumber) })} />}
          {reverse && <p className="mt-1 text-muted-foreground">{d.targetDollarBasis === 'today' ? 'Target in today’s dollars' : 'Target in enrollment-year dollars'}</p>}
          {!result.error && <p className="font-medium" aria-live="polite">{reverse
            ? 'Balance at enrollment ' + currency.format(result.enrollmentBalance)
            : difference(result.plannedMonthlyContribution - baseMonthly, 'each month')}</p>}
        </div>
      </div>
      <div className="mt-3 grid gap-2 border-t pt-3 md:grid-cols-2 md:gap-8">
        <div><span className="text-muted-foreground">Starting point </span>
          {currency.format(baseMonthly)}/mo → {currency.format(comparison.base.enrollmentBalance)}</div>
        {!result.error && <div><span className="text-muted-foreground">Goal </span>{currency.format(result.projectedTarget)} · {' '}
          <span className={excess < -.005 ? 'text-warning' : 'text-success'}>
            {Math.abs(excess) < .005 ? 'Goal met' : currency.format(Math.abs(excess)) + (excess > 0 ? ' above goal' : ' still needed')}
          </span></div>}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p>Your starting point stays unchanged.</p>
          {!result.error && <p className="text-muted-foreground">{d.collegeAge - d.childAge} years · {currency.format(resolved.inputs.openingBalance)} to start · {percent.format(resolved.inputs.annualReturn)} annual return</p>}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button variant="outline" onClick={reset} disabled={loading}>Reset</Button>
          <Button variant="ghost" onClick={exit} disabled={loading}>Exit comparison</Button>
        </div>
      </div>
    </section>}
    {stale && <div role="status" className="mb-4 rounded-sm border border-deco-gold/40 p-4 text-sm">
      <p>The source plan, date or linked assumptions changed. This comparison still uses its starting values.</p>
      <Button variant="link" className="mt-1 h-auto px-0" onClick={refreshComparison} disabled={loading}>Restart with latest inputs</Button>
    </div>}

    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className={card}>
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl font-semibold">{comparison ? 'Assumptions' : 'Plan inputs'}</h2>
        </div>
        <fieldset disabled={loading} className="min-w-0 space-y-5 p-[min(1.25rem,5vw)]">
          {!comparison && <div className="grid gap-1.5"><Label htmlFor="college-plan-name">Plan name</Label>
            <Input id="college-plan-name" value={active.planName} onChange={e => change({ ...active, planName: e.target.value })} /></div>}
          {!comparison && <div className="grid grid-cols-2 gap-2" role="group" aria-label="College calculation">
            {([['goal', 'Project balance'], ['contribution', 'Find required deposit']] as const).map(([mode, label]) =>
              <Button type="button" key={mode} variant={d.calculationMode === mode ? 'default' : 'outline'}
                className="h-auto min-h-11 whitespace-normal px-2 py-2 text-sm" aria-pressed={d.calculationMode === mode}
                onClick={() => patch({ calculationMode: mode })}>{label}</Button>)}
          </div>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-3">
            {numberField('childAge', 'Child’s current age', d.childAge, !!comparison)}
            {numberField('collegeAge', 'Enrollment age', d.collegeAge, !!comparison)}
          </div>
          {(!comparison || reverse) && numberField('monthlyContribution', reverse ? 'Already planned monthly deposit ($)' : 'Monthly deposit ($)', d.monthlyContribution ?? 0)}
          {numberField('currentBalance', resolved.linksAvailable ? 'Linked opening balance ($)' : 'Manual opening balance ($)',
            resolved.inputs.openingBalance, resolved.linksAvailable)}
          {numberField('returnRate', 'Annual effective return (%)', resolved.inputs.annualReturn,
            !comparison && d.useGlobalSettings !== false && !!settings, 100)}
          {!comparison && <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={d.useGlobalSettings !== false} onChange={e => patch({ useGlobalSettings: e.target.checked })} />
            Use household return assumption</label>}
          <div className="space-y-3 border-t border-white/10 pt-4">
            {(!comparison || !reverse) && numberField('targetAmount', 'Enrollment savings target ($)')}
            <div className="grid gap-1.5"><Label htmlFor="targetBasis">Target dollar basis</Label>
              <select id="targetBasis" className="min-h-11 w-full min-w-0 rounded-sm border px-2.5 text-base" value={d.targetDollarBasis ?? 'today'}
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
            <Button onClick={() => setShowResult(true)}>Calculate</Button>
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
        <div className="space-y-5 p-[min(1.25rem,5vw)]">
          {result.error && !comparison && <p role="alert" className="text-sm text-amber-300">{result.error}</p>}
          {!result.error && !showResult && <p className="text-sm text-muted-foreground">Choose Calculate to see your enrollment projection.</p>}
          {!result.error && showResult && <>
            {!comparison && <div className="space-y-2">
              <p className={caption}>{reverse ? 'Required monthly deposit' : 'Balance at enrollment'}</p>
              <p aria-live="polite" className="break-words font-display text-4xl font-semibold tracking-tight sm:text-5xl">
                {reverse && result.requiredMonthlyContribution === null ? 'Due now' : currency.format(reverse ? result.requiredMonthlyContribution! : result.enrollmentBalance)}
              </p>
              <p className="text-sm text-muted-foreground">Age {d.collegeAge} · {dateLabel(lastPoint.date!)} · Before tuition withdrawals</p>
            </div>}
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
            {!comparison && <Button ref={tryButton} onClick={() => beginComparison(ordinary)} disabled={loading}>Try a change</Button>}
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
