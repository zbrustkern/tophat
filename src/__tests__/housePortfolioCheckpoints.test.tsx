import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mortgageComparison, useHouseCalculations } from '@/hooks/useHouseCalculations';
import { usePortfolioLogic } from '@/hooks/usePortfolioLogic';
import { getEffectiveBalance } from '@/hooks/usePlanCalculations';
import { applyPortfolioQuotes, loadPortfolioQuotes, portfolioHistorySeries, reconstructPortfolio } from '@/lib/portfolioMarketData';
import { LiveOptionsScanner } from '@/components/LiveOptionsScanner';
import type { HousePlan, RebalancePlan } from '@/types/chart';

const { fetchOptions } = vi.hoisted(() => ({ fetchOptions: vi.fn() }));
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => fetchOptions }));

const home: HousePlan = {
  id: 'house', planType: 'house', planName: 'House', lastUpdated: new Date(0),
  details: { status: 'owned', currentValue: 20000, currentLoanBalance: 12000, remainingTermMonths: 12, interestRate: 0, appreciationRate: 0 },
};

const portfolio: RebalancePlan = {
  id: 'portfolio', planType: 'rebalance', planName: 'Portfolio', lastUpdated: new Date(0),
  details: {
    currentCash: 10, currentEquity: 999, targetAnnualReturn: 0.05, initialPrincipal: 0, monthlyContribution: 0,
    mockVix: 15, monthsElapsed: 0, assets: [{ id: 'holding', type: 'equity', symbol: 'SPY', price: 100, shares: 10 }],
  },
};

describe('standalone House and Portfolio', () => {
  it('pays $1,000 in principal each month at 0%, with no interest', () => {
    expect(mortgageComparison(home.details)?.basePayment).toBe(1000);
    const rows = useHouseCalculations().calculateHouseData(home, null, 0);
    expect(rows).toHaveLength(13);
    expect(rows.map(row => row.principalBalance)).toEqual(Array.from({ length: 13 }, (_, i) => 12000 - 1000 * i));
    expect(rows[12].totalInterestPaid).toBe(0);
  });

  it('models a zero-rate refinance against the same baseline and preserves the real mortgage terms', () => {
    const base = { ...home, details: { ...home.details, interestRate: .06 } };
    const whatIf = { ...base, details: { ...base.details, refinanceRate: 0, extraMonthlyPayment: 1000 } };
    const original = useHouseCalculations().calculateHouseData(base, null, 0);
    const comparison = useHouseCalculations().calculateHouseData(whatIf, null, 0);
    expect(mortgageComparison(whatIf.details)?.basePayment).toBeCloseTo(1032.8, 2);
    expect(mortgageComparison(whatIf.details)?.scenarioPayment).toBe(2000);
    expect(comparison.map(row => row.principalBalance)).toEqual(original.map(row => row.principalBalance));
    expect(comparison[6].scenarioPrincipalBalance).toBe(0);
    expect(comparison[12].scenarioTotalInterestPaid).toBe(0);
    expect(comparison[12].totalInterestPaid).toBeGreaterThan(0);
    expect(base.details.interestRate).toBe(0.06);
    expect(useHouseCalculations().calculateHouseData({ ...home, details: { ...home.details, remainingTermMonths: Infinity } }, null)).toEqual([]);
  });

  it('uses the same $1,000 holdings value in the model, a linked goal, and a snapshot', () => {
    const results = usePortfolioLogic().calculateRebalanceData(portfolio);
    expect(results.computedCash + results.computedEquity).toBe(1000);
    expect(getEffectiveBalance([portfolio.id], 0, [portfolio])).toBe(1000);
    expect(portfolioHistorySeries([{ id: '2026-01-01', details: portfolio.details, historySource: 'observed' }]))
      .toEqual([{ date: '2026-01-01', observed: 1000 }]);
  });

  it('keeps failed or stale prices from replacing local edits and applies the other prices', async () => {
    const before = { ...portfolio.details, assets: [
      ...portfolio.details.assets!,
      { id: 'bad', type: 'equity' as const, symbol: 'BAD', price: 10, shares: 1 },
      { id: 'changed', type: 'equity' as const, symbol: 'AAA', price: 10, shares: 1 },
    ] };
    const result = await loadPortfolioQuotes(before, async symbol => {
      if (symbol === 'BAD') throw new Error('unavailable');
      if (symbol === '^VIX') return NaN;
      return 105;
    });
    expect(result.unavailable).toEqual(['BAD', '^VIX']);
    expect(applyPortfolioQuotes(before, before, new Map())).toBe(before);
    const edited = { ...before, assets: before.assets.map(asset => asset.id === 'holding'
      ? { ...asset, shares: 12 } : asset.id === 'changed' ? { ...asset, symbol: 'OTHER', price: 50 } : asset) };
    const applied = applyPortfolioQuotes(edited, before, result.prices);
    expect(applied.assets?.map(({ symbol, price, shares }) => ({ symbol, price, shares }))).toEqual([
      { symbol: 'SPY', price: 105, shares: 12 }, { symbol: 'BAD', price: 10, shares: 1 }, { symbol: 'OTHER', price: 50, shares: 1 },
    ]);
    expect(applied.mockVix).toBe(15);
  });

  it('keeps reconstruction separate by source and drops incomplete dates instead of carrying current prices backward', () => {
    expect(reconstructPortfolio(portfolio.details, {})).toBeNull();
    expect(reconstructPortfolio(portfolio.details, { SPY: NaN })).toBeNull();
    const past = reconstructPortfolio(portfolio.details, { SPY: 80 })!;
    expect(portfolioHistorySeries([
      { id: '2026-01-01', details: portfolio.details, historySource: 'observed' },
      { id: 'reconstruction-2026-01-01', details: past, historySource: 'reconstructed' },
      { id: '2025-12-01', details: portfolio.details },
    ])).toEqual([{ date: '2025-12-01', unspecified: 1000 }, { date: '2026-01-01', observed: 1000, reconstructed: 800 }]);
  });

  it('clears old scanner results when the ticker changes or a scan fails', async () => {
    fetchOptions.mockResolvedValueOnce({ data: { success: true, currentPrice: 100, expirations: [] } });
    fetchOptions.mockRejectedValueOnce(new Error('Quote unavailable'));
    render(<LiveOptionsScanner availableCash={1000} />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan Options' }));
    expect(await screen.findByText(/Quoted Price for SPY/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Target Ticker'), { target: { value: 'QQQ' } });
    expect(screen.queryByText(/Quoted Price for SPY/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Scan Options' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Quote unavailable');
    expect(screen.queryByText(/Quoted Price for/)).not.toBeInTheDocument();
  });
});
