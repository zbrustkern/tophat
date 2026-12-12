import { useMemo } from 'react';
import { CARD_DATABASE, AIRLINE_TIERS, type CreditCard, type MonthlySpend, type SpendCategory, type Valuations } from '@/types/optimization';
import { cardValuePerDollar, SPEND_CATEGORIES, type WalletResult } from './useWalletCalculations';

export interface AirlineOptimizationResult {
  baselineYield: number;
  baselinePoints: number;
  baselineTier: string | null;
  newYield: number;
  newPoints: number;
  newTier: string | null;
  opportunityCost: number;
  additionalAnnualFee: number;
  statusGap: number;
  shifts: { category: SpendCategory; amountShifted: number }[];
}

interface Scenario {
  points: number;
  rewards: number;
  fee: number;
  shifts: AirlineOptimizationResult['shifts'];
}

type Airline = keyof typeof AIRLINE_TIERS;

function spendStatusPoints(card: CreditCard | undefined, annualSpend: number, airline: Airline) {
  const rules = card?.statusRules;
  const expectedType = airline === 'united' ? 'PQP' : 'LP';
  if (rules?.airline !== airline || rules.type !== expectedType) return 0;
  const points = Math.floor(Math.max(0, annualSpend) / (rules.earnRate || (airline === 'united' ? 15 : 1)));
  return rules.annualCap ? Math.min(points, rules.annualCap) : points;
}

function tierFromPoints(points: number, airline: Airline) {
  return [...AIRLINE_TIERS[airline]].reverse().find(tier => points >= tier.req)?.name ?? null;
}

export function useAirlineOptimization(
  _monthlySpend: MonthlySpend,
  valuations: Valuations,
  organicStatusPoints: Record<Airline, number>,
  targetAirline: Airline,
  targetTierReq: number,
  walletResult: WalletResult,
  targetCardId: string | null,
  customCards: CreditCard[] = []
) {
  const cardsById = useMemo(() => new Map([...CARD_DATABASE, ...customCards].map(card => [card.id, card])), [customCards]);

  const calculate = (): AirlineOptimizationResult => {
    const baselineSpend = new Map<string, number>();
    for (const category of SPEND_CATEGORIES) {
      const { cardId, spend } = walletResult.categoryBreakdown[category];
      baselineSpend.set(cardId, (baselineSpend.get(cardId) ?? 0) + spend);
    }

    const totalPoints = (spendByCard: Map<string, number>) => {
      let points = organicStatusPoints[targetAirline];
      spendByCard.forEach((spend, cardId) => {
        points += spendStatusPoints(cardsById.get(cardId), spend, targetAirline);
      });
      return points;
    };

    const baseline: Scenario = {
      points: totalPoints(baselineSpend),
      rewards: walletResult.totalYield,
      fee: 0,
      shifts: [],
    };
    let best = baseline;
    const target = targetCardId ? cardsById.get(targetCardId) : undefined;
    if (target?.statusRules.airline === targetAirline && baseline.points < targetTierReq) {
      const movable = SPEND_CATEGORIES.filter(category => {
        const { cardId, spend } = walletResult.categoryBreakdown[category];
        return spend > 0 && cardId !== target.id;
      });
      const fee = baselineSpend.has(target.id) ? 0 : target.annualFee;

      // At most 63 nonempty combinations of whole categories.
      for (let subset = 1; subset < 2 ** movable.length; subset++) {
        const spendByCard = new Map(baselineSpend);
        const shifts: Scenario['shifts'] = [];
        let rewards = baseline.rewards;
        movable.forEach((category, index) => {
          if ((subset & (1 << index)) === 0) return;
          const { cardId, spend, yield: priorRewards } = walletResult.categoryBreakdown[category];
          spendByCard.set(cardId, (spendByCard.get(cardId) ?? 0) - spend);
          spendByCard.set(target.id, (spendByCard.get(target.id) ?? 0) + spend);
          shifts.push({ category, amountShifted: spend });
          rewards += spend * cardValuePerDollar(target, category, valuations) - priorRewards;
        });

        const points = totalPoints(spendByCard);
        if (points <= baseline.points) continue;
        const bestReachesTier = best.points >= targetTierReq;
        const reachesTier = points >= targetTierReq;
        const greaterValue = rewards - fee > best.rewards - best.fee;
        const better = reachesTier
          ? !bestReachesTier || greaterValue
          : !bestReachesTier && (points > best.points || (points === best.points && greaterValue));
        if (better) best = { points, rewards, fee, shifts };
      }
    }

    return {
      baselineYield: baseline.rewards,
      baselinePoints: baseline.points,
      baselineTier: tierFromPoints(baseline.points, targetAirline),
      newYield: best.rewards,
      newPoints: best.points,
      newTier: tierFromPoints(best.points, targetAirline),
      opportunityCost: baseline.rewards - best.rewards,
      additionalAnnualFee: best.fee,
      statusGap: Math.max(0, targetTierReq - best.points),
      shifts: best.shifts,
    };
  };

  return { calculateAirline: calculate };
}
