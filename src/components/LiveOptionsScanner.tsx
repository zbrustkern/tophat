"use client";

import React, { useEffect, useId, useRef, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getFunctions, httpsCallable } from 'firebase/functions';

interface ResearchQuote {
  contractSymbol: string;
  expiration: string;
  strike: number;
  bid: number;
  collateral: number;
}

interface Scan {
  symbol: string;
  budget: number;
  currentPrice: number;
  quotes: ResearchQuote[];
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function futureExpiry(value: unknown, now: number): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  // With no expiry time in the contract, exclude the current UTC date as well.
  return Number.isFinite(timestamp) && timestamp > now &&
    new Date(timestamp).toISOString().slice(0, 10) === value;
}

function researchQuotes(expirations: unknown[], price: number, budget: number): ResearchQuote[] {
  const quotes: ResearchQuote[] = [];
  const now = Date.now();
  for (const group of expirations) {
    if (!record(group) || !futureExpiry(group.expiration, now) || !Array.isArray(group.puts)) continue;
    for (const put of group.puts) {
      if (!record(put) || typeof put.contractSymbol !== 'string' || !put.contractSymbol.trim() ||
          !positive(put.strike) || !positive(put.bid) || put.bid > put.strike ||
          put.strike >= price || put.inTheMoney !== false) continue;
      // Ask is optional, but a supplied invalid or crossed quote is inconsistent.
      if (put.ask !== undefined && (!positive(put.ask) || put.ask < put.bid)) continue;
      if (put.contractSize !== undefined && put.contractSize !== 'REGULAR') continue;
      const collateral = put.strike * 100;
      if (!Number.isFinite(collateral) || collateral > budget) continue;
      quotes.push({
        contractSymbol: put.contractSymbol.trim(), expiration: group.expiration,
        strike: put.strike, bid: put.bid, collateral,
      });
    }
  }
  // Conflicting or duplicated identifiers cannot describe distinct research rows reliably.
  const counts = new Map<string, number>();
  quotes.forEach(quote => counts.set(quote.contractSymbol, (counts.get(quote.contractSymbol) ?? 0) + 1));
  return quotes.filter(quote => counts.get(quote.contractSymbol) === 1);
}

export function LiveOptionsScanner() {
  const id = useId();
  const [symbol, setSymbol] = useState('SPY');
  const [budgetInput, setBudgetInput] = useState('10000');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const request = useRef(0);
  const scanSymbol = symbol.trim().toUpperCase();
  const budget = Number(budgetInput);
  const validBudget = budgetInput.trim() !== '' && positive(budget);
  const validSymbol = /^[A-Z][A-Z0-9.-]{0,14}$/.test(scanSymbol);

  useEffect(() => () => { request.current += 1; }, []);

  const clearResults = () => {
    request.current += 1;
    setScan(null);
    setError(null);
    setLoading(false);
  };

  const handleScan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validSymbol || !validBudget || loading) return;
    const currentRequest = ++request.current;
    setLoading(true);
    setScan(null);
    setError(null);
    try {
      const fetchOptionChain = httpsCallable<{ symbol: string }, unknown>(getFunctions(), 'fetch_option_chain');
      const { data } = await fetchOptionChain({ symbol: scanSymbol });
      if (currentRequest !== request.current) return;
      if (!record(data) || data.success !== true || !Array.isArray(data.expirations)) {
        throw new Error(record(data) && typeof data.message === 'string' && data.message.trim()
          ? data.message : 'Option quotes are unavailable. Try scanning again.');
      }
      if (!positive(data.currentPrice)) {
        throw new Error('Underlying price unavailable. Out-of-the-money quotes cannot be verified. Try scanning again.');
      }
      if (data.symbol !== undefined && (typeof data.symbol !== 'string' || data.symbol.trim().toUpperCase() !== scanSymbol)) {
        throw new Error('The response ticker does not match this scan. Try scanning again.');
      }
      setScan({ symbol: scanSymbol, budget, currentPrice: data.currentPrice,
        quotes: researchQuotes(data.expirations, data.currentPrice, budget) });
    } catch (failure) {
      if (currentRequest === request.current) {
        setScan(null);
        setError(failure instanceof Error && failure.message ? failure.message : 'Option quotes are unavailable. Try scanning again.');
      }
    } finally {
      if (currentRequest === request.current) setLoading(false);
    }
  };

  return (
    <Card className="mt-6 min-w-0 rounded-md border-white/20 bg-deco-onyx text-slate-100 shadow-none backdrop-blur-none">
      <CardHeader className="space-y-2 p-4">
        <CardTitle className="text-xl normal-case tracking-normal text-slate-100">Options research</CardTitle>
        <p className="text-sm text-slate-300">Explore put quotes with a hypothetical budget, independent of your portfolio. Inputs and results stay in this view only.</p>
      </CardHeader>
      <CardContent className="space-y-4 p-4 pt-0">
        <form onSubmit={handleScan} className="grid items-start gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${id}-symbol`}>Target ticker</Label>
            <Input id={`${id}-symbol`} value={symbol} maxLength={15} autoCapitalize="characters" spellCheck={false}
              className="h-11 rounded !border-slate-400 text-base focus-visible:ring-2 focus-visible:ring-offset-2"
              onChange={event => { clearResults(); setSymbol(event.target.value); }}
              aria-invalid={!validSymbol} aria-describedby={!validSymbol ? `${id}-symbol-help` : undefined} />
            {!validSymbol && <p id={`${id}-symbol-help`} className="text-sm text-amber-200">Enter a ticker using letters, numbers, dots or hyphens, starting with a letter.</p>}
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${id}-budget`}>Hypothetical budget ($)</Label>
            <Input id={`${id}-budget`} type="number" inputMode="decimal" min="0" step="any" value={budgetInput}
              className="h-11 rounded !border-slate-400 text-base focus-visible:ring-2 focus-visible:ring-offset-2"
              onChange={event => { clearResults(); setBudgetInput(event.target.value); }}
              aria-invalid={!validBudget} aria-describedby={!validBudget ? `${id}-budget-help` : undefined} />
            {!validBudget && <p id={`${id}-budget-help`} className="text-sm text-amber-200">Enter a finite budget greater than $0.</p>}
          </div>
          <Button type="submit" disabled={loading || !validSymbol || !validBudget}
            className="min-h-11 h-auto whitespace-normal rounded bg-deco-gold px-4 py-3 font-sans text-sm normal-case tracking-normal text-deco-onyx shadow-none hover:bg-deco-brass sm:col-span-2 sm:justify-self-start">
            {loading ? 'Scanning…' : 'Scan options'}
          </Button>
        </form>

        <p className="text-sm text-slate-300">Quotes may be delayed and market timestamps and execution prices are unverified. Missing bids are excluded and never replaced by last prices. Figures assume a standard 100-share contract and exclude fees. Nonstandard contracts are excluded when identified.</p>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div role="status" aria-live="polite" aria-atomic="true" className="text-sm text-slate-300">
          {loading ? 'Fetching option quotes…' : scan ? `${scan.quotes.length} eligible put quotes for ${scan.symbol}.` : 'Enter a ticker and hypothetical budget to research quotes.'}
        </div>
        {scan && (
          <div className="min-w-0 space-y-3 border-t border-white/20 pt-4">
            <p className="text-sm text-slate-300">Quoted price for {scan.symbol}: <strong className="text-slate-100 tabular-nums">{dollars.format(scan.currentPrice)}</strong>. Hypothetical budget: <span className="tabular-nums">{dollars.format(scan.budget)}</span>.</p>
            {scan.quotes.length ? (
              <div role="region" aria-label="Put quote details" tabIndex={0}
                className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deco-gold">
                <table className="w-full text-left text-sm">
                  <caption className="pb-3 text-left text-slate-300">Unranked quotes in provider order. Each strike is below the underlying price. Collateral is strike × 100 for one contract. Actual losses depend on the outcome.</caption>
                  <thead className="border-b border-white/20 text-slate-300">
                    <tr>
                      <th scope="col" className="p-2 pl-0 font-medium">Contract</th>
                      <th scope="col" className="p-2 font-medium">Expiry (UTC date)</th>
                      <th scope="col" className="p-2 text-right font-medium">Strike</th>
                      <th scope="col" className="p-2 text-right font-medium">Bid / share</th>
                      <th scope="col" className="p-2 pr-0 text-right font-medium">Collateral</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scan.quotes.map(quote => (
                      <tr key={quote.contractSymbol} className="border-b border-white/10">
                        <th scope="row" className="break-all p-2 pl-0 font-medium">{quote.contractSymbol}</th>
                        <td className="whitespace-nowrap p-2 tabular-nums">{quote.expiration}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{dollars.format(quote.strike)}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{dollars.format(quote.bid)}</td>
                        <td className="whitespace-nowrap p-2 pr-0 text-right tabular-nums">{dollars.format(quote.collateral)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-amber-200">No eligible put quotes within this hypothetical budget. Quotes need a positive bid, a strike below the underlying price and a future expiry date.</p>}
            <p className="text-sm text-slate-300">Missing or inconsistent data is excluded. Expiries must be after today (UTC). These research quotes cannot guarantee execution.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
