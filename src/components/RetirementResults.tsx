import { Button } from '@/components/ui/button';

export const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const percentage = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export interface RetirementMeasure {
  label: string;
  starting: number | null;
  whatIf?: number | null;
  percent?: boolean;
}

export function RetirementResults({ comparison, measures, alternativeLabel = 'What if' }: {
  comparison: boolean;
  measures: RetirementMeasure[];
  alternativeLabel?: string;
}) {
  if (comparison) {
    return (
      <div className="max-w-full overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <caption className="sr-only">Retirement scenario comparison</caption>
        <thead className="border-b border-white/15 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 text-left">Measure</th>
            <th scope="col" className="px-1 py-2 text-right">Starting point</th>
            <th scope="col" className="px-1 py-2 text-right">{alternativeLabel}</th>
            <th scope="col" className="py-2 text-right">Change</th>
          </tr>
        </thead>
        <tbody>
          {measures.map(({ label, starting, whatIf, percent }) => {
            const format = (value: number | null | undefined) => value == null ? '—' : percent ? `${percentage.format(value)}%` : dollars.format(value);
            const delta = starting == null || whatIf == null ? null : whatIf - starting;
            const change = delta == null ? '—' : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${percent ? `${percentage.format(Math.abs(delta))} pp` : dollars.format(Math.abs(delta))}`;
            return (
              <tr key={label} className="border-b border-white/10">
                <th scope="row" className="py-2 pr-1 text-left font-medium">{label}</th>
                <td className="px-1 py-2 text-right">{format(starting)}</td>
                <td className="px-1 py-2 text-right">{format(whatIf)}</td>
                <td className="py-2 text-right font-semibold text-deco-gold">{change}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    );
  }

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {measures.map(({ label, starting, percent }) => (
        <div key={label} className="rounded-sm border border-white/10 bg-slate-950/50 p-3">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words text-xl font-semibold text-deco-gold tabular-nums">
            {starting === null ? '—' : percent ? `${percentage.format(starting)}%` : dollars.format(starting)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function RetirementComparisonActions({ saving, canSave, reset, exit, save }: {
  saving: boolean;
  canSave: boolean;
  reset: () => void;
  exit: () => void;
  save: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={reset} disabled={saving}>Reset</Button>
      <Button variant="outline" onClick={exit} disabled={saving}>Exit comparison</Button>
      {canSave && <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save as a variant'}</Button>}
    </div>
  );
}
