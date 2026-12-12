import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAirlineOptimization } from '@/hooks/useAirlineOptimization';
import { DEFAULT_POINT_VALUES, EMPTY_CARD_SELECTION, EMPTY_SPEND, useWalletCalculations } from '@/hooks/useWalletCalculations';

describe('Airline whole-category reachability', () => {
  it('combines shifts that earn zero points individually and charges the new card fee once', () => {
    const spend = { ...EMPTY_SPEND, groceries: 2 / 3, gas: 2 / 3 };
    const { result } = renderHook(() => {
      const wallet = useWalletCalculations(spend, DEFAULT_POINT_VALUES, EMPTY_CARD_SELECTION).calculateWallet();
      return useAirlineOptimization(spend, DEFAULT_POINT_VALUES, { united: 0, american: 0 },
        'united', 2, wallet, 'united-club-infinite').calculateAirline();
    });
    expect(result.current).toMatchObject({
      baselineYield: 0,
      baselinePoints: 0,
      newPoints: 1,
      additionalAnnualFee: 525,
      statusGap: 1,
      shifts: [{ category: 'groceries', amountShifted: 8 }, { category: 'gas', amountShifted: 8 }],
    });
  });

  it('uses the highest-value shift that reaches the target and does not add an existing fee', () => {
    const spend = { ...EMPTY_SPEND, groceries: 150, travel: 150 };
    const cards = { ...EMPTY_CARD_SELECTION, gas: 'united-club-infinite', groceries: 'amex-bcp', travel: 'citi-double-cash' };
    const { result } = renderHook(() => {
      const wallet = useWalletCalculations(spend, DEFAULT_POINT_VALUES, cards).calculateWallet();
      return useAirlineOptimization(spend, DEFAULT_POINT_VALUES, { united: 0, american: 0 },
        'united', 120, wallet, 'united-club-infinite').calculateAirline();
    });
    expect(result.current).toMatchObject({
      newPoints: 120, additionalAnnualFee: 0, statusGap: 0,
      shifts: [{ category: 'travel', amountShifted: 1800 }],
    });
    expect(result.current.opportunityCost).toBeCloseTo(-50.4);
  });
});
