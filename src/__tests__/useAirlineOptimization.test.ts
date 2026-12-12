import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAirlineOptimization } from '@/hooks/useAirlineOptimization';
import { useWalletCalculations } from '@/hooks/useWalletCalculations';
import { CARD_DATABASE, type MonthlySpend, type SpendCategory, type Valuations } from '@/types/optimization';

const valuations: Valuations = {
  mileValue: 0.012, urValue: 0.015, mrValue: 0.013,
  statusTiers: {
    united: { silver: 0, gold: 1000, platinum: 2500, '1K': 5000 },
    american: { gold: 500, platinum: 1500, pro: 3000, execPro: 6000 },
  },
};
const noSpend: MonthlySpend = { groceries: 0, gas: 0, dining: 0, travel: 0, wholesale: 0, other: 0 };
const unitedCard = CARD_DATABASE[0];
const noStatusCards: Record<SpendCategory, string> = {
  groceries: 'citi-double-cash', gas: 'citi-double-cash', dining: 'citi-double-cash',
  travel: 'citi-double-cash', wholesale: 'citi-double-cash', other: 'citi-double-cash',
};

describe('Airline status shifts', () => {
  it('keeps 120 PQP when the spend is already on the proposed card', () => {
    const spend = { ...noSpend, travel: 150 };
    const { result } = renderHook(() => {
      const wallet = useWalletCalculations(spend, valuations, { ...noStatusCards, travel: unitedCard.id }).calculateWallet();
      return useAirlineOptimization(spend, valuations, { united: 0, american: 0 }, 'united', 4000, wallet, unitedCard.id).calculateAirline();
    });
    expect(result.current).toMatchObject({ baselinePoints: 120, newPoints: 120, statusGap: 3880, shifts: [], opportunityCost: 0 });
  });

  it('subtracts points earned on the displaced card and caps target earnings across categories', () => {
    const spend = { ...noSpend, travel: 150, dining: 150 };
    const target = { ...unitedCard, id: 'capped-target', statusRules: { ...unitedCard.statusRules, annualCap: 150 } };
    const displaced = { ...unitedCard, id: 'displaced', statusRules: { ...unitedCard.statusRules, earnRate: 100 } };
    const customCards = [target, displaced];
    const { result } = renderHook(() => {
      const wallet = useWalletCalculations(spend, valuations, { ...noStatusCards, travel: target.id, dining: displaced.id }, customCards).calculateWallet();
      return useAirlineOptimization(spend, valuations, { united: 0, american: 0 }, 'united', 4000, wallet, target.id, customCards).calculateAirline();
    });
    expect(result.current).toMatchObject({ baselinePoints: 138, newPoints: 150, statusGap: 3850, shifts: [{ category: 'dining', amountShifted: 1800 }] });
  });
});
