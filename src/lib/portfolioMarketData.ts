import type { Asset, RebalanceDetails } from '@/types/chart';
import { portfolioTotal } from '@/lib/portfolioValue';

export const volatilitySymbol = '^VIX';

export function equitySymbol(symbol: string) {
  return symbol.trim().toUpperCase();
}

function quoteSymbol(asset: Asset) {
  const symbol = equitySymbol(asset.symbol);
  if (asset.type === 'crypto' && symbol && !symbol.includes('-')) return symbol + '-USD';
  return symbol;
}

export function equitySymbols(details: RebalanceDetails) {
  return Array.from(new Set((details.assets ?? []).filter(asset => asset.type !== 'cash').map(quoteSymbol).filter(Boolean)));
}

export function isQuotePrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export async function loadPortfolioQuotes(details: RebalanceDetails, fetchPrice: (symbol: string) => Promise<unknown>) {
  const symbols = Array.from(new Set([...equitySymbols(details), volatilitySymbol]));
  const prices = new Map<string, number>();
  const unavailable: string[] = [];
  await Promise.all(symbols.map(async symbol => {
    try {
      const price = await fetchPrice(symbol);
      if (isQuotePrice(price)) {
        prices.set(symbol, price);
        return;
      }
    } catch {
      // An unavailable quote leaves the corresponding manual or last-known price in place.
    }
    unavailable.push(symbol);
  }));
  return { prices, unavailable: unavailable.sort() };
}

export function applyPortfolioQuotes(current: RebalanceDetails, beforeRequest: RebalanceDetails, prices: Map<string, number>) {
  const requestedAssets = new Map(beforeRequest.assets?.map(asset => [asset.id, asset]));
  let updated = false;
  const assets = current.assets?.map(asset => {
    const previous = requestedAssets.get(asset.id);
    const symbol = quoteSymbol(asset);
    const price = prices.get(symbol);
    if (asset.type === 'cash' || previous?.type !== asset.type || quoteSymbol(previous) !== symbol ||
        previous.price !== asset.price || price === undefined || price === asset.price) return asset;
    updated = true;
    return { ...asset, price };
  });
  const vix = prices.get(volatilitySymbol);
  const mockVix = vix === undefined || current.mockVix !== beforeRequest.mockVix ? current.mockVix : vix;
  return updated || mockVix !== current.mockVix ? { ...current, assets, mockVix } : current;
}

export function reconstructPortfolio(details: RebalanceDetails, prices: Record<string, number>): RebalanceDetails | null {
  if (!details.assets?.length || !equitySymbols(details).length) return null;
  const assets = details.assets.map(asset => {
    if (asset.type === 'cash') return asset;
    const price = prices[quoteSymbol(asset)];
    return isQuotePrice(price) ? { ...asset, price } : null;
  });
  if (assets.some(asset => asset === null)) return null;
  return { ...details, assets: assets.filter(asset => asset !== null) };
}

export type PortfolioHistoryPoint = {
  date: string;
  observed?: number;
  reconstructed?: number;
  unspecified?: number;
};

export function portfolioHistorySeries(
  rows: { id: string; details?: RebalanceDetails; historySource?: unknown }[],
): PortfolioHistoryPoint[] {
  const points = new Map<string, PortfolioHistoryPoint>();
  for (const { id, details, historySource } of rows) {
    if (!details || Object.keys(details).length === 0) continue;
    const reconstructed = historySource === 'reconstructed' || id.startsWith('reconstruction-');
    const date = id.replace(/^reconstruction-/, '');
    const source = reconstructed ? 'reconstructed' : historySource === 'observed' ? 'observed' : 'unspecified';
    const value = portfolioTotal(details);
    if (!Number.isFinite(value)) continue;
    const point = points.get(date) ?? { date };
    points.set(date, { ...point, [source]: value });
  }
  return Array.from(points.values()).sort((a, b) => a.date.localeCompare(b.date));
}
