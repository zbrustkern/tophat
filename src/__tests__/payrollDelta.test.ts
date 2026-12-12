import { describe, expect, it } from 'vitest';
import { fitPayroll, type TaxBasis } from '@/lib/calculations/payrollDelta';
import { calculateTaxes } from '@/lib/taxes/engine';
import { SUPPORTED_STATES } from '@/lib/taxes/brackets';

const modeled: Extract<TaxBasis, { mode: 'modeled' }> = {
  mode: 'modeled', annualTaxable: 100000, filingStatus: 'Single', state: 'TX', dependents: 0,
};
const observed: TaxBasis = { mode: 'observed', marginalRate: .25 };
const zero = { grossCents: 0, taxCents: 0, costCents: 0 };

describe('fitPayroll', () => {
  it('fits monthly gross to a monthly cash budget using annual tax changes', () => {
    expect(fitPayroll(modeled, 0, 200000, 100000)).toEqual({
      grossCents: 125000, taxCents: 25000, costCents: 100000,
    });
    expect(fitPayroll(modeled, 0, 100000, 100000)).toEqual({
      grossCents: 100000, taxCents: 20000, costCents: 80000,
    });
  });

  it('uses the MFJ filing unit and both federal and state taxes', () => {
    const basis = { ...modeled, annualTaxable: 250000, filingStatus: 'MarriedJointly' as const, state: 'CA' };
    expect(fitPayroll(basis, 0, 100000, 100000)).toEqual({
      grossCents: 100000, taxCents: 38000, costCents: 62000,
    });
    // MFJ at $100k is in the 10% federal bracket, versus Single's 20%.
    expect(fitPayroll({ ...modeled, filingStatus: 'MarriedJointly' }, 0, 100000, 100000))
      .toEqual({ grossCents: 100000, taxCents: 10000, costCents: 90000 });
  });

  it('crosses a bracket instead of applying the initial marginal rate throughout', () => {
    expect(fitPayroll({ ...modeled, annualTaxable: 71000 }, 0, 100000, 85000))
      .toEqual({ grossCents: 100000, taxCents: 15000, costCents: 85000 });
    expect(fitPayroll({ ...modeled, annualTaxable: 71000 }, 0, 200000, 85000).grossCents)
      .toBe(100000);
  });

  it('stops tax savings at the standard deduction and nonrefundable credit floor', () => {
    expect(fitPayroll({ ...modeled, annualTaxable: 21000 }, 0, 100000, 100000))
      .toEqual({ grossCents: 100000, taxCents: 5000, costCents: 95000 });
    const basis = { ...modeled, annualTaxable: 46000, dependents: 1 };
    const first = fitPayroll(basis, 0, 100000, 100000);
    expect(first).toEqual({ grossCents: 100000, taxCents: 5000, costCents: 95000 });
    expect(fitPayroll(basis, first.grossCents, 100000, 100000))
      .toEqual({ grossCents: 100000, taxCents: 0, costCents: 100000 });
    expect(fitPayroll({ ...modeled, annualTaxable: 0 }, 0, 100000, 50000))
      .toEqual({ grossCents: 50000, taxCents: 0, costCents: 50000 });
  });

  it('does not deduct existing contributions or the standard deduction twice', () => {
    // The caller has already removed existing payroll deductions to reach $65k.
    expect(fitPayroll({ ...modeled, annualTaxable: 65000 }, 0, 100000, 100000))
      .toEqual({ grossCents: 100000, taxCents: 10000, costCents: 90000 });
  });

  it.each<TaxBasis>([
    { ...modeled, annualTaxable: 71000, state: 'CA', dependents: 1 },
    { ...modeled, annualTaxable: 46000, dependents: 1 },
    { ...modeled, state: 'IL' },
    observed,
  ])('reconciles split proposals with one cumulative proposal: %j', basis => {
    const amounts = [1, 1, 1, 12345, 40000, 50003, 100000];
    let grossCents = 0, taxCents = 0, costCents = 0;
    for (const amount of amounts) {
      const next = fitPayroll(basis, grossCents, amount, amount);
      grossCents += next.grossCents;
      taxCents += next.taxCents;
      costCents += next.costCents;
    }
    expect({ grossCents, taxCents, costCents })
      .toEqual(fitPayroll(basis, 0, grossCents, grossCents));
  });

  it('carries fractional cents across observed proposals', () => {
    expect(fitPayroll(observed, 0, 1, 1)).toEqual({ grossCents: 1, taxCents: 0, costCents: 1 });
    expect(fitPayroll(observed, 1, 1, 1)).toEqual({ grossCents: 1, taxCents: 1, costCents: 0 });
    expect(fitPayroll(observed, 0, 200000, 100000))
      .toEqual({ grossCents: 133334, taxCents: 33334, costCents: 100000 });
    expect(fitPayroll({ mode: 'observed', marginalRate: 0 }, 500, 10000, 1234))
      .toEqual({ grossCents: 1234, taxCents: 0, costCents: 1234 });
  });

  it.each<TaxBasis>([modeled, observed, { mode: 'observed', marginalRate: .99999 }])
  ('returns no contribution for a zero cash or gross limit: %j', basis => {
    expect(fitPayroll(basis, 1, 100000, 0)).toEqual(zero);
    expect(fitPayroll(basis, 0, 0, 100000)).toEqual(zero);
  });

  it.each(SUPPORTED_STATES)('maximizes gross cents against actual annual tax deltas in %s', state => {
    const basis = { ...modeled, state, annualTaxable: 68000, dependents: 1 };
    const prior = 12347;
    const cap = 100003;
    const baseline = calculateTaxes(basis.annualTaxable, basis.filingStatus, state, basis.dependents).totalTax;
    const savings = (gross: number) => Math.round((baseline - calculateTaxes(
      Math.max(0, basis.annualTaxable - gross / 100 * 12), basis.filingStatus, state, basis.dependents,
    ).totalTax) / 12 * 100);
    for (const cash of [1, 7, 1234, 50000, 99999]) {
      const fit = fitPayroll(basis, prior, cap, cash);
      expect(fit.taxCents).toBe(savings(prior + fit.grossCents) - savings(prior));
      expect(fit.costCents).toBe(fit.grossCents - fit.taxCents);
      expect(fit.costCents).toBeLessThanOrEqual(cash);
      expect(fit.grossCents).toBeLessThanOrEqual(cap);
      if (fit.grossCents < cap) {
        const next = fit.grossCents + 1;
        expect(next - (savings(prior + next) - savings(prior))).toBeGreaterThan(cash);
      }
    }
  });

  it('does not mutate its basis and supports safe integer limits without midpoint overflow', () => {
    const basis = Object.freeze({ mode: 'observed' as const, marginalRate: 0 });
    expect(fitPayroll(basis, 0, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER))
      .toEqual({ grossCents: Number.MAX_SAFE_INTEGER, taxCents: 0, costCents: Number.MAX_SAFE_INTEGER });
  });

  it.each([-1, .5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, '100', null, undefined])
  ('rejects malformed monthly cents %s in every position', value => {
    for (let index = 0; index < 3; index++) {
      const amounts: [number, number, number] = [0, 100, 100];
      amounts[index] = value as number;
      expect(() => fitPayroll(modeled, ...amounts)).toThrow(RangeError);
    }
  });

  it('rejects cumulative cents outside the safe integer range', () => {
    expect(() => fitPayroll(observed, Number.MAX_SAFE_INTEGER, 1, 1)).toThrow(RangeError);
  });

  it.each([
    null, undefined, 0, 'modeled', [], {}, { mode: 'unknown' },
    ...[-1, NaN, Infinity, '100', null, undefined].map(annualTaxable => ({ ...modeled, annualTaxable })),
    ...['HeadOfHousehold', '', null, undefined].map(filingStatus => ({ ...modeled, filingStatus })),
    ...['ZZ', 'OR', 'tx', '', 'toString', '__proto__', null, undefined].map(state => ({ ...modeled, state })),
    ...[-1, .5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '1', null, undefined]
      .map(dependents => ({ ...modeled, dependents })),
    ...[-.01, 1, 25, NaN, Infinity, '0.25', null, undefined]
      .map(marginalRate => ({ mode: 'observed', marginalRate })),
  ])('rejects malformed tax bases even with zero limits: %j', basis => {
    expect(() => fitPayroll(basis as TaxBasis, 0, 0, 0)).toThrow(RangeError);
  });
});
