import type { Asset, RebalanceDetails } from '@/types/chart';
import { valuePortfolio } from '@/lib/portfolioValue';
import { effectiveMonthlyRate, projectMonthlyBalance } from '@/lib/math/schedule';

export const defaultSpeculativeCap = 0.10;
const epsilon = 1e-10;
const fraction = (x: number) => Number.isFinite(x) && x >= 0 && x <= 1;
const nonnegative = (x: number) => Number.isFinite(x) && x >= 0;

function monthsSince(d: RebalanceDetails, asOf: string) {
  if (!d.startDate) return d.monthsElapsed;
  const dates = [d.startDate, asOf].map(value => new Date(value + 'T00:00:00Z'));
  if (dates.some((date, i) => !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== [d.startDate, asOf][i])) return NaN;
  const [start, end] = dates;
  if (end < start) return NaN;
  // Month zero is the opening month. Count subsequent completed month ends.
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const next = new Date(+end + 86400000);
  return Math.max(0, months - (next.getUTCDate() === 1 ? 0 : 1));
}

export function isSpeculative(a: Asset) {
  return a.type === 'crypto' || a.riskTier === 'speculative';
}

// A manual percentage is a fixed share of the invested sleeve. Only the
// residual can be assigned automatically. A missing tier cannot raise the cap.
function weights(assets: Asset[], cap: number) {
  const auto = assets.filter(a => a.targetAllocation == null);
  const spec = auto.filter(isSpeculative);
  const ordinary = auto.length - spec.length;
  let fixed = 0, fixedSpec = 0;
  for (const a of assets) {
    if (a.targetAllocation == null) continue;
    if (!fraction(a.targetAllocation)) return 'Each target must be between 0% and 100%.';
    fixed += a.targetAllocation;
    if (isSpeculative(a)) fixedSpec += a.targetAllocation;
  }
  if (fixed > 1 + epsilon) return 'Manual targets exceed 100% of investments.';
  if (fixedSpec > cap + epsilon) return 'Manual speculative targets exceed the limit.';
  const rest = Math.max(0, 1 - fixed);
  if (!auto.length && rest > epsilon) return 'Manual targets must total 100% or leave a target on Auto.';
  const specWeight = Math.max(0, Math.min(rest * spec.length / (auto.length || 1), cap - fixedSpec));
  if (!ordinary && rest - specWeight > epsilon) return 'Unassigned weight exceeds the speculative limit. Leave a non-speculative holding on Auto.';
  return assets.map(a => a.targetAllocation ?? (isSpeculative(a) ? specWeight / spec.length : (rest - specWeight) / ordinary));
}

// VIX 20 is neutral. Each index point shifts cash by one percentage point.
export function cashTilt(base: number, vix?: number, drawdown = 0) {
  const bounded = (shift: number) => Math.max(-.05, Math.min(.05, shift));
  const vixShift = vix == null ? 0 : bounded((20 - vix) / 100);
  const tilt = bounded(vixShift - bounded(drawdown / 4));
  return Math.max(-base, Math.min(1 - base, tilt));
}

export function portfolioModel(d: RebalanceDetails, asOf: string) {
  const amounts = valuePortfolio(d);
  const { cash, invested, total } = amounts;
  const assets = d.assets ?? [];
  const holdings = assets.filter(a => a.type !== 'cash');
  const errors: string[] = [];
  const valid = [cash, invested, total].every(nonnegative) &&
    assets.every(a => nonnegative(a.price) && nonnegative(a.shares) && ['cash', 'equity', 'bond', 'crypto'].includes(a.type));
  if (!valid) errors.push('Check each class, price, quantity and balance. Use nonnegative values.');
  const months = monthsSince(d, asOf);
  let benchmark: number | null = null;
  try {
    benchmark = projectMonthlyBalance(d.initialPrincipal, d.monthlyContribution, effectiveMonthlyRate(d.targetAnnualReturn), months);
  } catch {
    errors.push('Check the opening amount, deposits, start date or whole elapsed months and a return above −100%.');
  }

  const reserve = d.portfolioPurpose === 'Cash Reserve';
  const base = d.cashTarget ?? (total > 0 ? cash / total : 0);
  const limit = d.speculativeCap ?? defaultSpeculativeCap;
  const floor = d.cashFloor ?? 0;
  const overlay = !reserve && d.useVixOverlay === true;
  if (!fraction(base) || !fraction(limit) || !nonnegative(floor)) errors.push('Use percentages from 0 to 100 and a nonnegative cash floor.');
  if (overlay && (!Number.isFinite(d.mockVix) || d.mockVix <= 0)) errors.push('Enter a positive VIX index level to compare this scenario.');
  const tilt = overlay ? cashTilt(base, d.mockVix) : 0;
  const targetCash = reserve ? total : Math.min(total, Math.max(floor, total * (base + tilt)));
  const targetInvested = total - targetCash;
  const targets = holdings.length && (targetInvested > 0 || holdings.some(a => a.targetAllocation != null))
    ? weights(holdings, limit) : holdings.map(() => 0);
  if (typeof targets === 'string') errors.push(targets);
  const allocation = !valid || typeof targets === 'string' || errors.length ? null : {
    targetCash, targetInvested, base, floorShortfall: Math.max(0, floor - total),
    cashDrift: cash - targetCash,
    positions: holdings.map((a, i) => {
      const value = a.shares * a.price;
      const target = targets[i] * targetInvested;
      return { id: a.id, symbol: a.symbol, value, weight: targets[i], target, drift: value - target };
    })
  };
  return { amounts, valid, months, benchmark, difference: benchmark !== null && valid ? total - benchmark : null, errors, allocation };
}
