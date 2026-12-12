import { describe, expect, it } from 'vitest';
import { portfolioModel } from '@/lib/calculations/portfolio';
import { DEMO_PLANS } from '@/lib/demoEngine';
import { applyPortfolioQuotes, equitySymbols, reconstructPortfolio } from '@/lib/portfolioMarketData';
import { portfolioTotal } from '@/lib/portfolioValue';
import type { Asset, RebalanceDetails } from '@/types/chart';

const demo = DEMO_PLANS.find(p => p.planType === 'rebalance')!.details as RebalanceDetails;
const model = (patch: Partial<RebalanceDetails> = {}) => portfolioModel({ ...demo, ...patch }, '2026-12-12');
const holding = (id: string, type: Asset['type'], targetAllocation?: number): Asset =>
  ({ id, symbol: id, type, targetAllocation, price: 100, shares: 1 });

describe('growth and allocation', () => {
  it('tracks month-end deposits separately from market scenarios', () => {
    const preview = model();
    expect(preview.benchmark).toBeCloseTo(1340442.74, 2);
    expect(preview.difference).toBeCloseTo(-90442.74, 2);
    expect(preview.amounts).toMatchObject({ total: 1250000, cash: 100000, bond: 270000, crypto: 130000, equity: 750000 });
    expect(model({ mockVix: 35 })).toEqual(preview);
    expect(model({ startDate: '2026-11-03', targetAnnualReturn: 0 }).benchmark).toBe(1000000);
    expect(model({ startDate: '2026-10-31', targetAnnualReturn: 0 }).benchmark).toBe(1002000);
    expect(model({ startDate: '2027-01-01' }).benchmark).toBeNull();
    expect(model({ startDate: '2026-02-31' }).benchmark).toBeNull();
    expect(model({ targetAnnualReturn: -1 }).benchmark).toBeNull();
  });

  it.each([15, 25, 25.01, 35])('bounds cash and speculation with no growth tier at VIX %s', mockVix => {
    const result = model({ useVixOverlay: true, mockVix });
    const { positions, targetCash, targetInvested } = result.allocation!;
    expect(targetCash).toBeGreaterThanOrEqual(62500);
    expect(targetCash).toBeLessThanOrEqual(187500.01);
    expect(positions.find(p => p.symbol === 'BTC')!.weight).toBeCloseTo(.10);
    expect(positions.reduce((sum, p) => sum + p.target, 0)).toBeCloseTo(targetInvested);
    expect(result.benchmark).toBe(model().benchmark);
  });

  it('gives automatic positions only residual weight and checks the aggregate cap', () => {
    const assets = [holding('VTI', 'equity', .6), holding('BND', 'bond'), holding('BTC', 'crypto')];
    const weights = model({ assets }).allocation!.positions.map(p => p.weight);
    expect(weights[0]).toBe(.6);
    expect(weights[1]).toBeCloseTo(.3);
    expect(weights[2]).toBeCloseTo(.1);
    for (const invalid of [
      [holding('BTC', 'crypto')], [holding('A', 'equity', .8)], [holding('A', 'bond', -1)],
      [holding('A', 'bond', .6), holding('B', 'equity', .7)],
      [holding('A', 'crypto', .06), holding('B', 'crypto', .06), holding('C', 'bond')],
    ]) expect(model({ assets: invalid }).allocation).toBeNull();
  });

  it('protects cash, handles flat legacy records and rejects malformed inputs', () => {
    expect(model({ cashFloor: 110000, mockVix: 35, useVixOverlay: true }).allocation!.targetCash).toBe(110000);
    expect(model({ portfolioPurpose: 'Cash Reserve' }).allocation!.targetInvested).toBe(0);
    expect(model({ assets: [] }).amounts.total).toBe(1250000);
    expect(model({ currentCash: -1, assets: [] }).valid).toBe(false);
    expect(model({ mockVix: NaN, useVixOverlay: true }).allocation).toBeNull();
  });

  it('requires complete quotes including bonds and USD crypto pairs for history', () => {
    expect(equitySymbols(demo)).toEqual(['VTI', 'VXUS', 'BND', 'BTC-USD']);
    const prices = { VTI: 250, VXUS: 60, BND: 75, 'BTC-USD': 65000 };
    expect(portfolioTotal(reconstructPortfolio(demo, prices)!)).toBe(1250000);
    expect(reconstructPortfolio(demo, { ...prices, BND: 0 })).toBeNull();
    expect(portfolioTotal(applyPortfolioQuotes(demo, demo, new Map([['BTC-USD', 65001], ['BND', 76], ['VIXY', 40]])))).toBe(1253602);
  });
});

it.each([[.02, 35, 0], [.50, 15, .55], [.02, 20, .02], [.50, 20, .50], [.98, 10, 1], [.1, 21, .09]])(
  'tilts relative to cash target %s at VIX %s', (cashTarget, mockVix, expected) => {
    const result = model({ cashTarget, mockVix, useVixOverlay: true, cashFloor: 0 });
    expect(result.allocation!.targetCash).toBeCloseTo(expected * result.amounts.total);
  });
