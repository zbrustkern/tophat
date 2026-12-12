'use client';

import { useState } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/clientApp';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { Button } from '@/components/ui/button';
import type { FundingSource, Split } from '@/lib/goalFunding';

const money = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const percent = (share?: number) => share == null ? '' : String(Number((share * 100).toFixed(6)));

const fingerprint = (rows: Split[]) =>
  JSON.stringify(rows.map(row => JSON.stringify([row.goalId, row.share])).sort());

export function GoalShares({ sources, disabled }: { sources: FundingSource[]; disabled: boolean }) {
  const { scope, isCurrentScope } = useFinanceScope();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const writable = scope.kind === 'account' && !disabled && !!db;
  const splits: Split[] = [];
  let valid = true;
  const rows = sources.map(({ account, available, claims }) => {
    let sum = 0;
    const fields = claims.map(({ goal, share }) => {
      const key = JSON.stringify([account.id, goal.id]);
      const value = edits[key] ?? percent(share);
      const amount = Number(value);
      const ok = value !== '' && Number.isFinite(amount) && amount >= 0 && amount <= 100;
      if (!ok) valid = false;
      else sum += amount;
      splits.push({ accountId: account.id, goalId: goal.id, share: amount / 100 });
      return <label key={key} className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span>{goal.planName}</span>
        <span className="flex items-center gap-2 tabular-nums">
          {ok && Number.isFinite(available) && <span>{money(available * amount / 100)}</span>}
          <input type="number" min="0" max="100" step="any" className="h-11 w-24 rounded border border-white/40 bg-slate-950 px-2"
            aria-label={account.planName + ' share for ' + goal.planName + ' (%)'} value={value} disabled={!writable || saving}
            onChange={e => { setEdits({ ...edits, [key]: e.target.value }); setError(''); }}/>%
        </span>
      </label>;
    });
    const excessive = sum > 100 + 1e-8;
    if (excessive) valid = false;
    return <fieldset key={account.id} className="mt-4 border-t border-white/15 py-2">
      <legend className="pr-2 font-medium">{account.planName}</legend>
      <p className="text-zinc-300">{money(available)} {account.details.portfolioPurpose === 'Cash Reserve' ? 'including protected reserve cash' : 'after the cash floor'} · {account.details.taxType ?? 'Tax type needed'} · {percent(account.details.targetAnnualReturn)}% annual assumption</p>
      {fields}
      {excessive && <p role="alert" className="text-amber-300">Shares total {sum.toFixed(2)}%. Reduce them to 100% or less.</p>}
    </fieldset>;
  });

  async function save() {
    if (!valid || !db || scope.kind !== 'account' || !isCurrentScope() || disabled || saving) return;
    const reference = doc(db, 'users', scope.uid, 'settings', 'global');
    setSaving(true);
    setError('');
    try {
      await runTransaction(db, async tx => {
        const stored = await tx.get(reference);
        const previous: Split[] = stored.data()?.goalShares ?? [];
        if (!isCurrentScope()) throw new Error();
        for (const source of sources) {
          const saved = previous.filter(s => s.accountId === source.account.id);
          if (fingerprint(saved) !== fingerprint(source.storedShares)) throw new Error();
        }
        const other = previous.filter(s => !sources.some(source => source.account.id === s.accountId));
        if (other.length + splits.length > 100) throw new RangeError();
        tx.set(reference, { goalShares: [...other, ...splits] }, { merge: true });
      });
      if (isCurrentScope()) setEdits({});
    } catch (reason) {
      if (isCurrentScope()) setError(reason instanceof RangeError
        ? 'You can save up to 100 goal shares across all accounts.'
        : 'Could not confirm these shares. Check for changed sources or a connection problem before retrying.');
    } finally {
      if (isCurrentScope()) setSaving(false);
    }
  }

  return <details className="mt-4 text-sm" open={sources.some(source => !!source.error)}>
    <summary className="cursor-pointer text-deco-gold">Account shares by goal</summary>
    <p className="mt-2 text-zinc-300">Split each account across its selected goals. A total below 100% leaves money unassigned. Changes affect household estimates only after saving.</p>
    {rows}
    {writable && <Button disabled={!valid || saving || !Object.keys(edits).length} onClick={save}>{saving ? 'Saving…' : 'Save shares'}</Button>}
    {error && <p role="alert" className="text-amber-300">{error}</p>}
  </details>;
}
