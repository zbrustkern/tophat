import { SUPPORTED_STATES } from '@/lib/taxes/brackets';
import { calculateTaxes } from '@/lib/taxes/engine';

export type TaxBasis = {
  mode: 'modeled';
  /** Annual taxable wages after existing deductions, before the standard deduction. */
  annualTaxable: number;
  filingStatus: 'Single' | 'MarriedJointly';
  state: string;
  dependents: number;
} | {
  mode: 'observed';
  marginalRate: number;
};

const nonnegativeCents = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** Fit an incremental monthly pre-tax contribution. taxCents is positive tax savings. */
export function fitPayroll(
  basis: TaxBasis,
  priorGrossCents: number,
  grossLimitCents: number,
  cashLimitCents: number,
): { grossCents: number; taxCents: number; costCents: number } {
  if (![priorGrossCents, grossLimitCents, cashLimitCents].every(nonnegativeCents) ||
      !Number.isSafeInteger(priorGrossCents + grossLimitCents)) {
    throw new RangeError('Payroll amounts must be nonnegative safe integers in monthly cents.');
  }
  if (!basis || typeof basis !== 'object' || Array.isArray(basis)) {
    throw new RangeError('Select a valid payroll tax basis.');
  }

  let cumulativeTaxSavings: (grossCents: number) => number;
  if (basis.mode === 'observed') {
    if (!Number.isFinite(basis.marginalRate) || basis.marginalRate < 0 || basis.marginalRate >= 1) {
      throw new RangeError('The observed marginal tax rate must be a fraction from zero to less than one.');
    }
    cumulativeTaxSavings = gross => Math.round(gross * basis.marginalRate);
  } else if (basis.mode === 'modeled') {
    if (!Number.isFinite(basis.annualTaxable) || basis.annualTaxable < 0 ||
        (basis.filingStatus !== 'Single' && basis.filingStatus !== 'MarriedJointly') ||
        typeof basis.state !== 'string' || !SUPPORTED_STATES.includes(basis.state) ||
        !nonnegativeCents(basis.dependents)) {
      throw new RangeError('Check taxable wages, filing status, supported state and dependent count.');
    }
    const taxAt = (gross: number) => calculateTaxes(
      Math.max(0, basis.annualTaxable - (gross / 100) * 12),
      basis.filingStatus, basis.state, basis.dependents,
    ).totalTax;
    const baselineTax = taxAt(0);
    cumulativeTaxSavings = gross => Math.round(((baselineTax - taxAt(gross)) / 12) * 100);
  } else {
    throw new RangeError('Select a modeled or observed payroll tax basis.');
  }

  // Round cumulative savings, then difference them: credits and fractional cents
  // belong to the filing unit, rather than being reapplied to each proposal.
  const priorTaxCents = cumulativeTaxSavings(priorGrossCents);
  const maximumTaxCents = cumulativeTaxSavings(priorGrossCents + grossLimitCents);
  if (!nonnegativeCents(priorTaxCents) || !nonnegativeCents(maximumTaxCents)) {
    throw new RangeError('Payroll tax savings exceed the supported cent range.');
  }
  const resultAt = (grossCents: number) => {
    const taxCents = cumulativeTaxSavings(priorGrossCents + grossCents) - priorTaxCents;
    return { grossCents, taxCents, costCents: grossCents - taxCents };
  };
  // A rounded tax saving must never create a contribution from a zero budget.
  if (cashLimitCents === 0 || grossLimitCents === 0) {
    return { grossCents: 0, taxCents: 0, costCents: 0 };
  }

  let low = 0;
  let high = grossLimitCents;
  while (low < high) {
    const middle = low + Math.ceil((high - low) / 2);
    if (resultAt(middle).costCents <= cashLimitCents) low = middle;
    else high = middle - 1;
  }
  return resultAt(low);
}
