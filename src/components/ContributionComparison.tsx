'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from './ui/button';
import { SaleCostIllustration } from './SaleCostIllustration';
import { ContributionPolicyFields, HouseholdPolicyFields, PolicyNumber, wrapperNames } from './ContributionPolicyFields';
import { classes, invested, labels, projectContribution, total, type Mix } from '@/lib/calculations/contribution';
import type { ContributionContext } from '@/lib/contributionContext';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (amount: number) => dollars.format(amount).replace(/\.00$/, '');
const signed = (amount: number) => (amount >= .005 ? '+' : '') + money(Math.abs(amount) < .005 ? 0 : amount);
const panel = 'min-w-0 space-y-3 rounded-sm border border-white/15 bg-[#171B1C] p-4 sm:p-5';
const toggle = 'flex min-h-11 cursor-pointer items-center gap-3';
const button = 'min-h-11 h-auto whitespace-normal px-3 py-2 font-sans text-sm normal-case tracking-normal';
type Result = ReturnType<typeof projectContribution>;
type Group = Pick<Result, 'before' | 'after' | 'target'>;

function MixTable({ base, scenario, changes, tactical }: {
  base: Group; scenario?: Group; changes: Mix; tactical?: Mix;
}) {
  const headings = ['Before', 'Deposit', 'After', 'After vs. target', ...(scenario ? ['Tactical deposit', 'Tactical after', 'After vs. target'] : [])];
  const grid = 'grid gap-2 ' + (scenario ? 'lg:grid-cols-8' : 'lg:grid-cols-5');
  return <div className="text-sm tabular-nums">
    <div aria-hidden className={grid + ' hidden items-end py-2 text-right text-zinc-300 lg:grid'}>
      <span className="text-left">Class</span>{headings.map((h,i) => <span key={i}>{h}</span>)}
    </div>
    {(['cash', ...classes] as const).map(c => {
      const values = [money(base.before[c]), signed(changes[c]), money(base.after[c]), signed(base.after[c] - base.target[c]),
        ...(scenario && tactical ? [signed(tactical[c]), money(scenario.after[c]), signed(scenario.after[c] - scenario.target[c])] : [])];
      return <div key={c} className={grid + ' grid-cols-1 border-t border-white/15 py-3'}>
        <h3 className="font-semibold">{labels[c]}</h3>
        {values.map((v, i) => <div key={i} className="flex min-w-0 flex-wrap justify-between gap-1 lg:block lg:text-right">
          <span className="text-zinc-300 lg:sr-only">{i === 6 ? 'Tactical after vs. target' : headings[i]}</span>
          <span className={'break-words ' + (i === 1 || i === 4 ? 'text-deco-gold' : '')}>{v}</span>
        </div>)}
      </div>;
    })}
  </div>;
}

function Outcomes({ result }: { result: Result }) {
  return <div className="space-y-1 text-sm text-zinc-300">
    {result.changes.cash > result.residual && <p>{money(result.changes.cash - result.residual)} goes toward the cash target.
      {' '}This account starts with {money(result.before.cash)} in cash and targets {money(result.target.cash)} after the deposit.
      {result.household && <> Household cash target · {money(result.household.target.cash)}.</>}</p>}
    {result.floorShortfall > 0 && <p className="text-amber-200">The protected cash amount is still short by {money(result.floorShortfall)}.</p>}
    {result.blocked.length > 0 && <p>Excluded by deposit rules · {result.blocked.map(c => labels[c]).join(', ')}</p>}
    {result.priority.some(c => result.changes[c] > 0) && <p>Below the band and funded first · {result.priority.filter(c => result.changes[c] > 0).map(c => labels[c]).join(', ')}</p>}
    {result.capped && <p>The speculative limit restricts new crypto exposure.</p>}
    {result.residual > 0 && <p>{money(result.residual)} stays in cash beyond the cash target because no eligible gap can absorb it.</p>}
  </div>;
}

export function ContributionComparison({ context, onExit }: { context: ContributionContext; onExit: () => void }) {
  const [revision, reset] = useState(0);
  return <Experiment key={revision} context={context} onReset={() => reset(revision + 1)} onExit={onExit}/>;
}

function Experiment({ context, onExit, onReset }: { context: ContributionContext; onExit: () => void; onReset: () => void }) {
  const [deposit, setDeposit] = useState(500);
  const [account, setAccount] = useState(context.account);
  const [group, setGroup] = useState(context.household);
  const [useGroup, setUseGroup] = useState(context.useHousehold);
  const [extra, setExtra] = useState(0);
  const [horizon, setHorizon] = useState(12);
  const [useVix, setUseVix] = useState(false);
  const [vix, setVix] = useState(context.vix);
  const [useDraw, setUseDraw] = useState(false);
  const [draw, setDraw] = useState(20);
  const edited = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  const overlay = useVix || useDraw;
  let base: Result | undefined, tactical: Result | undefined, error = '';
  const manual = horizon <= 12 ? extra : 0;
  try {
    if (!Number.isFinite(extra) || extra < 0 || !Number.isSafeInteger(horizon) || horizon < 0) {
      throw new Error('Check the extra withdrawal and enter whole months.');
    }
    const input = { account: { ...account, floor: account.floor + manual }, deposit, household: useGroup ? group : undefined };
    base = projectContribution(input);
    if (overlay) tactical = projectContribution({ ...input, vix: useVix ? vix : undefined, drawdown: useDraw ? draw / 100 : undefined });
  } catch (e) {
    error = e instanceof Error ? e.message : 'Review the comparison inputs.';
  }
  function exit() {
    if (!edited.current || window.confirm('Discard the comparison and return to your unchanged portfolio draft?')) onExit();
  }

  return <main className="mx-auto w-full min-w-0 max-w-6xl space-y-5 pb-8 text-zinc-100 [overflow-wrap:anywhere]"
    onChangeCapture={() => { edited.current = true; }}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm text-deco-gold">{account.name} · {account.wrapper ? wrapperNames[account.wrapper] : 'Account type unknown'}</p>
        <h1 ref={title} tabIndex={-1} className="mt-1 scroll-mt-32 font-display text-2xl font-semibold focus:outline-none sm:text-3xl">Compare a deposit</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className={button} variant="outline" onClick={onReset}>Reset comparison</Button>
        <Button className={button} onClick={exit}>Exit comparison</Button>
      </div>
    </header>
    <section className={panel + ' border-deco-gold/40'}>
      <div className="grid min-w-0 items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <PolicyNumber label="One-time deposit ($)" value={deposit} onChange={setDeposit}/>
        <div aria-live="polite" aria-atomic="true">
          {base && <>
            <h2 className="font-display text-2xl font-semibold tabular-nums text-deco-gold">{money(invested(base.changes))} invested · {money(base.changes.cash)} held in cash</h2>
            <p className="mt-1 text-sm">Account value {money(total(base.before))} → {money(total(base.after))}. No sales or transfers between accounts.</p>
          </>}
          {error && <p role="alert" className="text-amber-200">{error}</p>}
        </div>
      </div>
      <p className="text-sm text-zinc-300">Local preview using the starting inputs from {context.asOf}. Your {money(context.savedDeposit)} monthly deposit and household cash flow stay unchanged.</p>
      {context.flat && <p className="text-sm text-zinc-300">Flat investment balances are treated as equities. Enter holdings to distinguish bonds and crypto.</p>}
      {context.warnings.map((w,i) => <p className="text-amber-200" key={i}>{w} New money stays in cash until this is resolved.</p>)}
      {account.reserve && !context.warnings.length && <p>This account is a cash reserve. The full deposit stays in cash.</p>}
      {account.reserve && invested(account.amounts) > 0 && <p className="text-sm text-amber-200">Part of this reserve is invested. Its value can change and the comparison leaves those holdings in place.</p>}
      {base && <Outcomes result={base}/>}
    </section>
    <section className={panel}>
      <h2 className="font-display text-xl">Cash protection</h2>
      {base && <p className="text-sm">Of today’s cash, {money(base.protectedCash)} is protected and {money(base.unprotectedCash)} is above the reserve. Both remain in place.</p>}
      <p className="text-sm text-zinc-300">Cash floor {money(context.floor)}. We add linked needs due within 12 months and protect at least the resulting amount, even if the cash target is lower.</p>
      {account.floor + manual > account.amounts.cash && invested(account.amounts) > 0 &&
        <p className="text-sm text-amber-200">Current cash falls short of protected needs. Invested holdings can change in value before the money is needed.</p>}
      {context.withdrawals.map((w,i) => <p className="text-sm text-amber-100" key={i}>{w.name} · {w.amount !== null ? money(w.amount) + ' set aside as a target' :
        w.months > 12 ? 'outside the 12-month window' : 'reserve protected separately'} · {w.months ? w.months + ' months away' : 'due now'}</p>)}
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-deco-gold">Add a separate withdrawal</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          <PolicyNumber label="Additional amount ($)" value={extra} onChange={setExtra}/>
          <PolicyNumber label="Months until needed" value={horizon} onChange={setHorizon}/>
        </div>
        {extra > 0 && horizon > 12 && <p className="mt-2 text-sm">Outside the 12-month window. This amount is excluded from protected cash.</p>}
      </details>
    </section>
    <section className={panel}>
      <h2 className="font-display text-xl">Test the policy</h2>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-deco-gold">Account targets and restrictions</summary>
        <div className="mb-3 max-w-sm">
          <PolicyNumber label="Account cash target (%)" max={100} value={account.cashPercent}
            onChange={cashPercent => setAccount({ ...account, cashPercent })}/>
        </div>
        <ContributionPolicyFields policy={account.policy} onChange={policy => setAccount({ ...account, policy })}/>
      </details>
      {group ? <div className="border-t border-white/15 pt-2">
        <label className={toggle}><input type="checkbox" checked={useGroup} onChange={e => setUseGroup(e.target.checked)}/>Apply household targets too</label>
        {useGroup && <details>
          <summary className="min-h-11 cursor-pointer py-2 text-deco-gold">Household targets and locations</summary>
          <p className="mb-3 text-sm text-zinc-300">Only gaps in both mixes can receive this deposit. Included accounts · {[account, ...group.others].map(a => a.name).join(', ')}</p>
          <HouseholdPolicyFields policy={group.policy} onChange={policy => setGroup({ ...group, policy })}/>
        </details>}
      </div> : <p className="text-sm text-zinc-300">Standalone account. Include it on the dashboard to compare with other accounts.</p>}
      <div className="grid gap-3 border-t border-white/15 pt-2 sm:grid-cols-2">
        <div>
          <label className={toggle}><input type="checkbox" checked={useVix} onChange={e => setUseVix(e.target.checked)}/>Test VIX</label>
          {useVix && <PolicyNumber label="VIX index level" value={vix} onChange={setVix}/>}
        </div>
        <div>
          <label className={toggle}><input type="checkbox" checked={useDraw} onChange={e => setUseDraw(e.target.checked)}/>Test a drawdown</label>
          {useDraw && <PolicyNumber label="Decline from peak (%)" max={100} value={draw} onChange={setDraw}/>}
        </div>
      </div>
      {overlay && <p className="text-sm text-zinc-300">VIX 20 is neutral. Each point above 20 lowers the cash target by one percentage point. Each point below raises it by one. A 4% drawdown lowers the target by one point. The combined shift is limited to five percentage points and applies to both account and enabled household targets before cash protections.</p>}
      {tactical && <div className="space-y-2 border-l-2 border-deco-gold pl-3">
        <p className="font-semibold">Tactical illustration · {money(invested(tactical.changes))} invested · {money(tactical.changes.cash)} held in cash</p>
        <p className="text-sm">Cash target shift before protections · {Number((100 * tactical.tilt).toFixed(2))} points</p>
        <Outcomes result={tactical}/>
      </div>}
    </section>
    {base && <section className={panel}>
      <h2 className="font-display text-xl">Where the deposit goes</h2>
      <p className="text-sm text-zinc-300">A positive difference means the class is above its target after the deposit. New stock and bond amounts assume non-speculative exposure.</p>
      <MixTable base={base} scenario={tactical} changes={base.changes} tactical={tactical?.changes}/>
      {base.household && <details>
        <summary className="min-h-11 cursor-pointer py-2 text-deco-gold">Household before and after</summary>
        <MixTable base={base.household} scenario={tactical?.household} changes={base.changes} tactical={tactical?.changes}/>
      </details>}
    </section>}
    <p className="text-sm text-zinc-300">Sale costs are unknown. You can explore a separate sale below without changing this comparison.</p>
    <SaleCostIllustration taxType={account.wrapper} invested={invested(account.amounts)}/>
  </main>;
}
