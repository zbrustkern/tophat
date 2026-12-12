import { useMemo } from 'react';
import { Valuations, CARD_DATABASE, AIRLINE_TIERS, SpendCategory, CreditCard, MonthlySpend } from '@/types/optimization';
import { WalletResult } from './useWalletCalculations';

export interface AirlineOptimizationResult {
  baselineYield: number;
  baselinePoints: number;
  baselineTier: string | null;

  newYield: number;
  newPoints: number;
  newTier: string | null;

  opportunityCost: number;
  statusGap: number;
  shifts: { category: SpendCategory; amountShifted: number }[];
}

function spendStatusPoints(card: CreditCard | undefined, annualSpend: number, airline: 'united' | 'american') {
  const rules = card?.statusRules;
  const expectedType = airline === 'united' ? 'PQP' : 'LP';
  if (rules?.airline !== airline || rules.type !== expectedType) return 0;
  const points = Math.floor(Math.max(0, annualSpend) / (rules.earnRate || (airline === 'united' ? 15 : 1)));
  return rules.annualCap ? Math.min(points, rules.annualCap) : points;
}

export function useAirlineOptimization(
  monthlySpend: MonthlySpend,
  valuations: Valuations,
  organicStatusPoints: { united: number; american: number },
  targetAirline: 'united' | 'american',
  targetTierReq: number,
  walletResult: WalletResult,
  targetCardId: string | null,
  customCards: CreditCard[] = []
) {
  const ALL_CARDS = useMemo(() => [...CARD_DATABASE, ...customCards], [customCards]);

  const getTierFromPoints = (points: number, airline: 'united' | 'american') => {
    const tiers = AIRLINE_TIERS[airline];
    for (let i = tiers.length - 1; i >= 0; i--) {
      if (points >= tiers[i].req) {
        return tiers[i].name;
      }
    }
    return null;
  };

  const getCardValuePerDollar = (card: CreditCard, category: SpendCategory) => {
    let val = 0;
    if (card.currency === 'CashBack') val = card.multipliers[category] / 100;
    else if (card.currency === 'UR') val = card.multipliers[category] * valuations.urValue;
    else if (card.currency === 'MR') val = card.multipliers[category] * valuations.mrValue;
    else val = card.multipliers[category] * valuations.mileValue;
    return val;
  };

  const calculate = (): AirlineOptimizationResult => {
    const categories: SpendCategory[] = ['groceries', 'gas', 'dining', 'travel', 'wholesale', 'other'];

    const cardsById = new Map(ALL_CARDS.map(card => [card.id, card]));
    const spendByCard = new Map<string, number>();
    for (const category of categories) {
      const { cardId, spend } = walletResult.categoryBreakdown[category];
      spendByCard.set(cardId, (spendByCard.get(cardId) ?? 0) + spend);
    }

    let baselinePoints = organicStatusPoints[targetAirline];
    spendByCard.forEach((spend, cardId) => {
      baselinePoints += spendStatusPoints(cardsById.get(cardId), spend, targetAirline);
    });

    const baselineTier = getTierFromPoints(baselinePoints, targetAirline);
    const targetCard = ALL_CARDS.find(c => c.id === targetCardId);

    if (!targetCard || targetCard.statusRules.airline !== targetAirline) {
      return {
        baselineYield: walletResult.totalYield,
        baselinePoints,
        baselineTier,
        newYield: walletResult.totalYield,
        newPoints: baselinePoints,
        newTier: baselineTier,
        opportunityCost: 0,
        statusGap: Math.max(0, targetTierReq - baselinePoints),
        shifts: []
      };
    }

    let newPoints = baselinePoints;
    let newYield = walletResult.totalYield;
    const shifts: { category: SpendCategory; amountShifted: number }[] = [];

    // Prioritize categories where the target card is relatively better
    const orderedCategories = [...categories].sort((a, b) => {
      const currentA = walletResult.categoryBreakdown[a];
      const currentB = walletResult.categoryBreakdown[b];
      const targetA = getCardValuePerDollar(targetCard, a);
      const targetB = getCardValuePerDollar(targetCard, b);
      const baselineRateA = currentA.spend > 0 ? currentA.yield / currentA.spend : 0;
      const baselineRateB = currentB.spend > 0 ? currentB.yield / currentB.spend : 0;
      
      const deltaA = baselineRateA - targetA;
      const deltaB = baselineRateB - targetB;
      return deltaA - deltaB; 
    });

    for (const cat of orderedCategories) {
      if (newPoints >= targetTierReq) break;
      const { cardId, spend: annualSpend, yield: baselineYieldForCat } = walletResult.categoryBreakdown[cat];
      if (annualSpend <= 0 || cardId === targetCard.id) continue;

      const displacedCard = cardsById.get(cardId);
      const displacedSpend = spendByCard.get(cardId) ?? 0;
      const targetSpend = spendByCard.get(targetCard.id) ?? 0;
      const targetGain = spendStatusPoints(targetCard, targetSpend + annualSpend, targetAirline)
        - spendStatusPoints(targetCard, targetSpend, targetAirline);
      const displacedLoss = spendStatusPoints(displacedCard, displacedSpend, targetAirline)
        - spendStatusPoints(displacedCard, displacedSpend - annualSpend, targetAirline);
      const pointsGained = targetGain - displacedLoss;
      if (pointsGained <= 0) continue;

      const targetYieldForCat = annualSpend * getCardValuePerDollar(targetCard, cat);
      spendByCard.set(cardId, displacedSpend - annualSpend);
      spendByCard.set(targetCard.id, targetSpend + annualSpend);
      newYield += targetYieldForCat - baselineYieldForCat;
      newPoints += pointsGained;
      shifts.push({ category: cat, amountShifted: annualSpend });
    }

    const opportunityCost = walletResult.totalYield - newYield;
    const newTier = getTierFromPoints(newPoints, targetAirline);
    const statusGap = Math.max(0, targetTierReq - newPoints);

    return {
      baselineYield: walletResult.totalYield,
      baselinePoints,
      baselineTier,
      newYield,
      newPoints,
      newTier,
      opportunityCost,
      statusGap,
      shifts
    };
  };

  return { calculateAirline: calculate };
}
