import type { portfolioModel } from '@/lib/calculations/portfolio';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const money = (n: number | null) => n == null || !Number.isFinite(n) ? '—' : dollars.format(n);
const delta = (n: number | null) => (n !== null && n >= .005 ? '+' : '') + money(n != null && Math.abs(n) < .005 ? 0 : n);
const pct = (n: number) => (n * 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%';

export function PortfolioReview({ result }: { result: ReturnType<typeof portfolioModel> }) {
  const { amounts, valid, months, benchmark, difference, allocation } = result;
  return <section className="space-y-4 rounded-sm border border-deco-gold/30 bg-card p-4 sm:p-6">
    <h2 className="font-display text-xl">Growth and allocation</h2>
    <dl aria-live="polite" className="grid gap-4 sm:grid-cols-3">
      {[
        ['Portfolio today', money(valid ? amounts.total : null)],
        [benchmark == null ? 'Growth benchmark' : 'Benchmark · ' + months + ' months', money(benchmark)],
        ['Above / below path', delta(difference)]
      ].map(([label, value]) => <div key={label}>
        <dt className="text-sm text-zinc-300">{label}</dt>
        <dd className="break-words text-2xl font-semibold tabular-nums text-deco-gold">{value}</dd>
      </div>)}
    </dl>
    <p className="text-sm text-zinc-300">The benchmark assumes steady growth and deposits at month end. The difference includes any change in deposits or withdrawals. Moving cash within the account leaves the total unchanged.</p>
    {valid && <div className="grid grid-cols-2 gap-3 border-y border-white/15 py-3 text-sm sm:grid-cols-4">
      {([['Cash', amounts.cash], ['Equities', amounts.equity], ['Bonds', amounts.bond], ['Crypto', amounts.crypto]] as const)
        .map(([label, value]) => <div key={label} className="break-words tabular-nums"><span className="block text-zinc-400">{label}</span>{money(value)}</div>)}
    </div>}
    {result.errors.map(error => <p className="text-sm text-amber-300" role="alert" key={error}>{error}</p>)}
    {allocation && <>
      <h3 className="font-display text-lg">Allocation comparison</h3>
      <p className="text-sm text-zinc-300">Positive differences are above target. Targets describe a hypothetical mix before costs and taxes.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="text-zinc-300"><tr><th className="py-2 text-left">Holding</th><th>Current</th><th>Target</th><th>Difference</th></tr></thead>
          <tbody>{[
            { id: 'cash-total', symbol: 'Cash', value: amounts.cash, target: allocation.targetCash, drift: allocation.cashDrift },
            ...allocation.positions,
            { id: 'invested-total', symbol: 'Total invested', value: amounts.invested, target: allocation.targetInvested, drift: -allocation.cashDrift }
          ].map((row, i) => <tr key={i + row.id} className="border-t border-white/10">
            <th className="py-2 pr-2 text-left font-medium">{row.symbol || 'Unnamed'}
              {'weight' in row && typeof row.weight === 'number' && <span className="ml-2 text-xs text-zinc-400">{pct(row.weight)}</span>}</th>
            <td className="pl-2">{money(row.value)}</td><td className="pl-2">{money(row.target)}</td><td className="pl-2">{delta(row.drift)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {allocation.floorShortfall > 0 && <p className="text-amber-300">The cash floor exceeds this account by {money(allocation.floorShortfall)}.</p>}
    </>}
  </section>;
}
