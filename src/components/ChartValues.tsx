import { moneyFormatter } from '@/components/MoneyInput';

// Reuse the plotted rows, including gaps when one scenario ends earlier.
export function ChartValues<T extends object>({ rows, columns, period, periodLabel }: {
  rows: T[];
  columns: readonly { key: keyof T; label: string }[];
  period: (point: T) => string | number;
  periodLabel: string;
}) {
  return <details className="mt-2 text-sm">
    <summary className="cursor-pointer py-3 text-primary">View chart values</summary>
    <div tabIndex={0} role="region" aria-label="Yearly chart values" className="max-h-80 overflow-auto">
      <table className="w-full text-right tabular-nums">
        <caption className="sr-only">Yearly projections in dollars</caption>
        <thead className="sticky top-0 bg-secondary"><tr>
          <th scope="col" className="p-2 text-left">{periodLabel}</th>
          {columns.map(({ label }) => <th scope="col" className="p-2" key={label}>{label}</th>)}
        </tr></thead>
        <tbody>{rows.map(row => <tr key={period(row)} className="border-b">
          <th scope="row" className="p-2 text-left">{period(row)}</th>
          {columns.map(({ key, label }) => {
            const value = row[key];
            return <td key={label} className="whitespace-nowrap p-2">
              {typeof value === 'number' && Number.isFinite(value) ? moneyFormatter.format(value) : '—'}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}
