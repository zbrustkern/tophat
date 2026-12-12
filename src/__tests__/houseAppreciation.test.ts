import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { monthlyPayment, useHouseCalculations } from '@/hooks/useHouseCalculations';
import type { HousePlan } from '@/types/chart';

const home: HousePlan = {
  id: 'test-home', planType: 'house', planName: 'Test Home', lastUpdated: new Date(0),
  details: { status: 'owned', currentValue: 100000, currentLoanBalance: 50000, interestRate: 0.12, remainingTermMonths: 360 },
};

function projection(appreciationRate: number) {
  const { result } = renderHook(useHouseCalculations);
  return result.current.calculateHouseData({ ...home, details: { ...home.details, appreciationRate } }, null);
}

describe('effective annual home appreciation', () => {
  it.each([[.12, 112000], [-.1, 90000], [0, 100000]])('compounds %p to the stated annual factor after twelve months', (rate, expected) => {
    const rows = projection(rate);
    expect(rows[0].homeValue).toBe(100000);
    expect(rows[12].homeValue).toBeCloseTo(expected, 6);
  });

  it('supports a complete loss at the boundary and rejects rates below it', () => {
    const loss = projection(-1);
    expect(loss[0].homeValue).toBe(100000);
    expect(loss[1].homeValue).toBe(0);
    expect(loss[12].homeValue).toBe(0);
    expect(projection(-1.01)).toEqual([]);
  });

  it('keeps the nominal mortgage convention at 1% monthly interest on a 12% annual mortgage', () => {
    const rows = projection(.12);
    expect(rows[1].totalInterestPaid).toBe(500);
    expect(rows[1].principalBalance).toBeCloseTo(50500 - monthlyPayment(50000, .12, 360), 8);
  });
});
