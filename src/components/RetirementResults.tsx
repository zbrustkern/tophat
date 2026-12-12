import { Button } from '@/components/ui/button';

import { moneyFormatter, moneyText } from '@/components/MoneyInput';
export const dollars = moneyFormatter;
export const formatMoney = (value: number | null | undefined) => value == null || !Number.isFinite(value)
  ? 'Unavailable' : dollars.format(Object.is(value, -0) ? 0 : value);

export function monthlyChange(before: number | null | undefined, after: number | null | undefined, label: string) {
  if (before == null || after == null || !Number.isFinite(after - before)) return '';
  const delta = after - before;
  return Math.abs(delta) < .005 ? `No change in ${label}.` :
    `${formatMoney(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'} in ${label} per month.`;
}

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
      <div className="min-w-0 max-w-full">
      <table role="table" className="block w-full border-collapse text-sm tabular-nums sm:table">
        <caption className="sr-only">Retirement scenario comparison</caption>
        <thead role="rowgroup" className="sr-only sm:not-sr-only sm:table-header-group border-b border-border text-sm text-muted-foreground">
          <tr role="row">
            <th role="columnheader" scope="col" className="py-2 text-left">Measure</th>
            <th role="columnheader" scope="col" className="px-1 py-2 text-right">Starting point</th>
            <th role="columnheader" scope="col" className="px-1 py-2 text-right">{alternativeLabel}</th>
            <th role="columnheader" scope="col" className="py-2 text-right">Change</th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="block sm:table-row-group">
          {measures.map(({ label, starting, whatIf, percent }) => {
            const format = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? 'Unavailable' : percent ? `${percentage.format(value)}%` : dollars.format(value);
            const delta = starting == null || whatIf == null ? null : whatIf - starting;
            const displayedDelta = delta == null ? 0 : Number(moneyText(delta));
            const change = delta == null || !Number.isFinite(delta) ? 'Unavailable' : `${displayedDelta > 0 ? '+' : displayedDelta < 0 ? '−' : ''}${percent ? `${percentage.format(Math.abs(delta))} pp` : dollars.format(Math.abs(delta))}`;
            return (
              <tr role="row" key={label} className="grid gap-2 border-b border-border py-3 sm:table-row sm:py-0">
                <th role="rowheader" scope="row" className="text-left font-medium sm:py-2 sm:pr-1">{label}</th>
                <td role="cell" data-label="Starting point" className="flex flex-wrap justify-between gap-2 before:content-[attr(data-label)] sm:table-cell sm:px-1 sm:py-2 sm:text-right sm:before:content-none">{format(starting)}</td>
                <td role="cell" data-label={alternativeLabel} className="flex flex-wrap justify-between gap-2 before:content-[attr(data-label)] sm:table-cell sm:px-1 sm:py-2 sm:text-right sm:before:content-none">{format(whatIf)}</td>
                <td role="cell" data-label="Change" className="flex flex-wrap justify-between gap-2 font-semibold text-deco-gold before:content-[attr(data-label)] sm:table-cell sm:py-2 sm:text-right sm:before:content-none">{change}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    );
  }

  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {measures.map(({ label, starting, percent }) => (
        <div key={label} className="rounded-sm border border-white/10 bg-secondary p-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words text-xl font-semibold text-deco-gold tabular-nums">
            {starting === null || !Number.isFinite(starting) ? 'Unavailable' : percent ? `${percentage.format(starting)}%` : dollars.format(starting)}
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
