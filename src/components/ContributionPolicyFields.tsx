import type { ContributionPolicy, HouseholdPolicy, RebalanceDetails } from '@/types/chart';
import { classes, labels, policyIssue } from '@/lib/calculations/contribution';

export const wrapperNames: Record<NonNullable<RebalanceDetails['taxType']>, string> = {
  taxable: 'Taxable', preTax: 'Pre-tax', postTax: 'Roth', '529': '529', crypto: 'Alternative'
};

export const amountControl = 'min-h-11 min-w-0 w-full rounded-sm border border-[#808B89] bg-[#222827] px-3 py-2 text-base text-zinc-100 tabular-nums focus-visible:outline-deco-gold';
export function PolicyNumber({ label, value, onChange, max }: {
  label: string; value: number; onChange: (value: number) => void; max?: number
}) {
  return <label className="grid min-w-0 gap-1 text-sm">{label}
    <input className={amountControl} type="number" step="any" inputMode="decimal" min="0" max={max}
      value={Number.isFinite(value) ? value : ''} onChange={e => onChange(e.target.valueAsNumber)}/>
  </label>;
}

export function ContributionPolicyFields({ policy, onChange }: {
  policy: ContributionPolicy; onChange: (next: ContributionPolicy) => void
}) {
  const issue = policyIssue(policy);
  return <div className="space-y-3 text-sm">
    <p className="text-zinc-300">Divide investments excluding cash. Classes below target by more than the band get priority, then the rest share what remains by shortfall.</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {classes.map(c => <PolicyNumber key={c} label={labels[c] + ' (%)'} value={policy.weights[c]} max={100}
        onChange={value => onChange({ ...policy, weights: { ...policy.weights, [c]: value } })}/>)}
      <PolicyNumber label="Band (points)" value={policy.band} max={100} onChange={band => onChange({ ...policy, band })}/>
    </div>
    {issue && <p className="text-amber-200" role="alert">{issue}</p>}
    <fieldset className="flex min-w-0 flex-wrap gap-x-5">
      <legend>Allow new deposits in</legend>
      {classes.map(c => <label key={c} className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={!policy.excluded.includes(c)} onChange={e => onChange({ ...policy,
          excluded: e.target.checked ? policy.excluded.filter(v => v !== c) : [...policy.excluded, c] })}/>{labels[c]}
      </label>)}
    </fieldset>
  </div>;
}

export function HouseholdPolicyFields({ policy, onChange }: {
  policy: HouseholdPolicy; onChange: (next: HouseholdPolicy) => void
}) {
  return <div className="space-y-4 text-sm">
    <PolicyNumber label="Household cash target (%)" value={policy.cashPercent} max={100}
      onChange={cashPercent => onChange({ ...policy, cashPercent })}/>
    <ContributionPolicyFields policy={policy} onChange={next => onChange({ ...policy, ...next })}/>
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-deco-gold">Restrictions by account type</summary>
      <p className="mb-3 text-zinc-300">Check a class to exclude it from new deposits in that type of account. Existing positions stay in place.</p>
      {(Object.keys(wrapperNames) as (keyof typeof wrapperNames)[]).map(wrapper =>
        <fieldset key={wrapper} className="flex min-w-0 flex-wrap gap-x-4 border-t border-white/15">
          <legend className="pr-3">{wrapperNames[wrapper]}</legend>
          {classes.map(asset => {
            const others = policy.locations.filter(r => r.asset !== asset || r.wrapper !== wrapper);
            return <label className="flex min-h-11 items-center gap-2" key={asset}>
              <input type="checkbox" checked={others.length !== policy.locations.length}
                onChange={e => onChange({ ...policy, locations: e.target.checked ? [...others, { asset, wrapper }] : others })}/>
              {labels[asset]}
            </label>;
          })}
        </fieldset>)}
    </details>
  </div>;
}
