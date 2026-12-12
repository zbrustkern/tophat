import type { RebalanceDetails } from '@/types/chart';

export function valuePortfolio({ assets, currentCash, currentEquity }: RebalanceDetails) {
  const amounts = { cash: 0, equity: 0, bond: 0, crypto: 0 };
  if (!assets?.length) {
    amounts.cash = currentCash ?? 0;
    amounts.equity = currentEquity ?? 0;
  }
  for (const asset of assets ?? []) {
    if (Object.hasOwn(amounts, asset.type)) amounts[asset.type] += asset.price * asset.shares;
  }
  const invested = amounts.equity + amounts.bond + amounts.crypto;
  return { ...amounts, invested, total: amounts.cash + invested };
}

export function portfolioTotal(details: RebalanceDetails) {
  return valuePortfolio(details).total;
}
