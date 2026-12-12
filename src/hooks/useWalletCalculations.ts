import { useMemo } from 'react';
import { MonthlySpend, Valuations, CARD_DATABASE, SpendCategory, CreditCard } from '@/types/optimization';

export const SPEND_CATEGORIES: readonly SpendCategory[] = ['groceries', 'gas', 'dining', 'travel', 'wholesale', 'other'];
export const EMPTY_SPEND: MonthlySpend = { groceries: 0, gas: 0, dining: 0, travel: 0, wholesale: 0, other: 0 };
export const EMPTY_CARD_SELECTION: Record<SpendCategory, string> = {
  groceries: '', gas: '', dining: '', travel: '', wholesale: '', other: '',
};

export const DEFAULT_POINT_VALUES: Valuations = {
  mileValue: 0.012, urValue: 0.015, mrValue: 0.013,
  statusTiers: {
    united: { silver: 0, gold: 1000, platinum: 2500, '1K': 5000 },
    american: { gold: 500, platinum: 1500, pro: 3000, execPro: 6000 },
  },
};

export function cardValuePerDollar(card: CreditCard, category: SpendCategory, valuations: Valuations) {
  const multiplier = card.multipliers[category] ?? 0;
  if (card.currency === 'CashBack') return multiplier / 100;
  if (card.currency === 'UR') return multiplier * valuations.urValue;
  if (card.currency === 'MR') return multiplier * valuations.mrValue;
  return multiplier * valuations.mileValue;
}

export interface WalletResult {
  totalYield: number;
  totalFees: number;
  netValue: number;
  categoryBreakdown: Record<SpendCategory, { spend: number; cardId: string; yield: number; name: string }>;
}

export function useWalletCalculations(
  monthlySpend: MonthlySpend,
  valuations: Valuations,
  currentWalletIds: Record<SpendCategory, string>,
  customCards: CreditCard[] = []
) {
  const ALL_CARDS = useMemo(() => [...CARD_DATABASE, ...customCards], [customCards]);

  const calculate = (): WalletResult => {
    let totalYield = 0;
    const uniqueCards = new Map<string, CreditCard>();
    
    const breakdown = {} as Record<SpendCategory, { spend: number; cardId: string; yield: number; name: string }>;

    SPEND_CATEGORIES.forEach(cat => {
      const card = ALL_CARDS.find(c => c.id === currentWalletIds[cat]);
      if (card) uniqueCards.set(card.id, card);
      
      const annualSpend = (monthlySpend[cat] || 0) * 12;
      const catYield = card ? annualSpend * cardValuePerDollar(card, cat, valuations) : 0;
      totalYield += catYield;
      
      breakdown[cat] = {
        spend: annualSpend,
        cardId: card?.id ?? '',
        name: card?.name ?? 'No card assigned',
        yield: catYield
      };
    });

    let totalFees = 0;
    uniqueCards.forEach(card => { totalFees += card.annualFee; });

    return {
      totalYield,
      totalFees,
      netValue: totalYield - totalFees,
      categoryBreakdown: breakdown
    };
  };

  return { calculateWallet: calculate };
}
