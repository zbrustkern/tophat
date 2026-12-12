/** Level deposits occur after growth at the end of each month. */
export function effectiveMonthlyRate(annualRate: number): number {
  if (!Number.isFinite(annualRate) || annualRate <= -1) throw new RangeError('Annual return must exceed −100%.');
  return Math.expm1(Math.log1p(annualRate) / 12);
}

function growthFactors(monthlyRate: number, months: number) {
  if (!Number.isFinite(monthlyRate) || monthlyRate <= -1 || !Number.isSafeInteger(months) || months < 0) {
    throw new RangeError('Enter a valid return and a whole number of months.');
  }
  const exponent = months * Math.log1p(monthlyRate);
  return {
    principal: Math.exp(exponent),
    deposits: monthlyRate === 0 ? months : Math.expm1(exponent) / monthlyRate
  };
}

function amount(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Amount is outside the supported range.');
  return value;
}

export function projectMonthlyBalance(openingBalance: number, monthlyDeposit: number, monthlyRate: number, months: number): number {
  const factors = growthFactors(monthlyRate, months);
  return amount(amount(openingBalance) * factors.principal + amount(monthlyDeposit) * factors.deposits);
}

/** Null means the target is due now and cannot be reached with future deposits. */
export function solveMonthlyDeposit(openingBalance: number, target: number, monthlyRate: number, months: number): number | null {
  const factors = growthFactors(monthlyRate, months);
  const deficit = amount(target) - amount(amount(openingBalance) * factors.principal);
  if (deficit <= 0) return 0;
  if (months === 0) return null;
  return amount(deficit / factors.deposits);
}
