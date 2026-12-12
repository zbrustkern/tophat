import type { RebalanceDetails } from '@/types/chart';

export function valuePortfolio({ assets, currentCash, currentEquity }: RebalanceDetails) {
  if (!assets?.length) return { cash: currentCash ?? 0, equity: currentEquity ?? 0 };
  return assets.reduce((amounts, asset) => {
    if (asset.type === 'cash' || asset.type === 'equity') {
      amounts[asset.type] += asset.price * asset.shares;
    }
    return amounts;
  }, { cash: 0, equity: 0 });
}

export function portfolioTotal(details: RebalanceDetails) {
  const { cash, equity } = valuePortfolio(details);
  return cash + equity;
}
