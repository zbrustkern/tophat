'use client';

import { useId, useState, type CSSProperties } from 'react';
import type { RebalanceDetails } from '@/types/chart';

type Props = { taxType: RebalanceDetails['taxType']; invested: number };
type Holding = '' | 'short' | 'long';
const empty = { amount: '', basis: '', rate: '', fees: '' };
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (value: number) => dollars.format(Math.abs(value) < .005 ? 0 : value);
// Scope the canonical dark roles here while the shared theme still uses older colors.
const palette = {
  '--card': '192 9.8% 10%', '--card-foreground': '42.86 43.75% 93.73%',
  '--secondary': '160 8.11% 14.51%', '--muted-foreground': '144 3.5% 71.96%',
  '--input': '169.09 4.55% 52.35%', '--border': '188.57 5.79% 23.73%',
  '--primary': '45.86 64.63% 52.35%', '--ring': '45.86 64.63% 52.35%',
  '--destructive': '0 100% 80%',
} as CSSProperties;
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const control = `min-h-11 w-full min-w-0 rounded border border-input !bg-secondary px-3 py-2 text-base !text-card-foreground ${focus}`;

function read(value: string) {
  // Text inputs retain incomplete drafts instead of silently coercing them to zero.
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) ? Number(value) : NaN;
}

export function SaleCostIllustration({ taxType, invested }: Props) {
  return <details key={taxType ?? 'unknown'} style={palette} className="min-w-0 rounded-md border border-border bg-card p-4 text-card-foreground">
    <summary className={`min-h-11 cursor-pointer py-2 font-medium text-primary ${focus}`}>
      Hypothetical sale costs
    </summary>
    {taxType === 'taxable' ? <SaleInputs invested={invested}/> :
      <p className="text-sm text-muted-foreground">Sale costs unknown. This illustration is available only for an account marked taxable.</p>}
  </details>;
}

function SaleInputs({ invested }: { invested: number }) {
  const id = useId();
  const [draft, setDraft] = useState(empty);
  const [holding, setHolding] = useState<Holding>('');
  const values = { amount: read(draft.amount), basis: read(draft.basis), rate: read(draft.rate), fees: read(draft.fees) };
  const available = Number.isFinite(invested) && invested >= 0;
  const amountLimit = available ? Math.min(invested, Number.MAX_SAFE_INTEGER) : 0;
  const fields = [
    { key: 'amount', label: 'Hypothetical sale amount (USD)', max: amountLimit,
      help: available ? `Enter $0 to ${money(amountLimit)}, up to the invested amount.` : 'Invested amount unavailable. Sale costs remain unknown.' },
    { key: 'basis', label: 'Cost basis of the portion sold (USD)', max: Number.MAX_SAFE_INTEGER,
      help: 'Enter the original cost of just this portion. It may exceed the sale amount.' },
    { key: 'rate', label: `Assumed ${holding ? holding + '-term ' : ''}tax rate (%)`, max: 100,
      help: 'Enter your own assumption from 0% to 100% for the selected holding classification.' },
    { key: 'fees', label: 'Assumed sale fees (USD)', max: values.amount,
      help: 'Enter $0 for no fees. Fees cannot exceed the sale amount.' },
  ] as const;
  const errors = Object.fromEntries(fields.map(field => {
    const value = values[field.key];
    const error = !draft[field.key].trim() ? 'Enter a value to estimate costs.' :
      !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER ? 'Enter a nonnegative decimal within the supported range (up to 9,007,199,254,740,991).' :
      !Number.isFinite(field.max) ? 'Enter a valid sale amount first.' :
      value > field.max ? `Enter a value no greater than ${field.key === 'rate' ? '100%' : money(field.max)}.` : '';
    return [field.key, error];
  }));
  const valid = available && holding !== '' && fields.every(field => !errors[field.key]);
  const gain = values.amount - values.basis;
  const tax = Math.max(0, gain) * (values.rate / 100);
  const cost = tax + values.fees;

  return <div className="space-y-4 pt-2">
    <p className="max-w-prose text-sm text-muted-foreground">A local illustration using only your assumptions. Leaving this view discards your entries. No recommendation or order is created.</p>
    <div role="status" aria-atomic="true" className="space-y-2">
      {valid ? <>
        <p className="font-display text-xl font-semibold tabular-nums">Estimated sale costs · {money(cost)}</p>
        <dl className="flex flex-wrap gap-4 text-sm">
          {[
            ['Gain / loss before fees', gain], ['Estimated tax', tax],
            ['Assumed fees', values.fees], ['Sale proceeds after estimated costs', values.amount - cost],
          ].map(([label, value]) => <div key={label} className="min-w-0 flex-[1_1_12rem]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{money(value as number)}</dd>
          </div>)}
        </dl>
      </> : <p className="font-medium">Sale costs unknown. Enter every assumption and resolve any invalid values.</p>}
    </div>
    <p className="max-w-prose text-sm text-muted-foreground">Estimated tax = positive gain before fees × your selected rate. Fees are added separately. Losses and fees create no assumed tax benefit. This simplified illustration does not determine tax rules or your actual liability.</p>
    <div className="flex flex-wrap gap-4">
      <div className="min-w-0 flex-[1_1_14rem] space-y-2">
        <label htmlFor={`${id}-holding`} className="block text-sm font-medium">Holding classification</label>
        <select id={`${id}-holding`} className={control} value={holding} aria-describedby={`${id}-holding-help`}
          onChange={event => { setHolding(event.target.value as Holding); setDraft({ ...draft, rate: '' }); }}>
          <option value="">Choose a classification</option>
          <option value="short">Short-term</option>
          <option value="long">Long-term</option>
        </select>
        <p id={`${id}-holding-help`} className="text-sm text-muted-foreground">Classify this portion yourself. Changing classification clears the assumed rate.</p>
      </div>
      {fields.map(field => <div key={field.key} className="min-w-0 flex-[1_1_14rem] space-y-2">
        <label htmlFor={`${id}-${field.key}`} className="block text-sm font-medium">{field.label}</label>
        <input id={`${id}-${field.key}`} type="text" inputMode="decimal" autoComplete="off" className={control}
          value={draft[field.key]} disabled={field.key === 'rate' && !holding}
          aria-invalid={!!errors[field.key]} aria-describedby={`${id}-${field.key}-help ${id}-${field.key}-error`}
          onChange={event => setDraft({ ...draft, [field.key]: event.target.value })}/>
        <p id={`${id}-${field.key}-help`} className="text-sm text-muted-foreground">{field.help}</p>
        <p id={`${id}-${field.key}-error`} className="text-sm text-destructive">{errors[field.key]}</p>
      </div>)}
    </div>
    <button type="button" className={`min-h-11 rounded border border-input px-4 py-2 text-sm hover:bg-secondary ${focus}`}
      onClick={() => { setDraft(empty); setHolding(''); }}>Reset illustration</button>
  </div>;
}
