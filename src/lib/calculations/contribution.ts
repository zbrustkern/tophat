import type { ContributionPolicy, HouseholdPolicy, InvestmentClass, RebalanceDetails } from '@/types/chart';
import { cashTilt, isSpeculative } from './portfolio';

export const classes: InvestmentClass[] = ['equity', 'bond', 'crypto'];
export const labels = { equity: 'Equities', bond: 'Bonds', crypto: 'Crypto', cash: 'Cash' };
export type Mix = Record<InvestmentClass | 'cash', number>;
export type Account = {
  id: string;
  name: string;
  wrapper: RebalanceDetails['taxType'];
  amounts: Mix;
  speculative: number;
  cap: number;
  floor: number;
  reserve: boolean;
  cashPercent: number;
  policy: ContributionPolicy;
};
export type Scenario = {
  account: Account;
  deposit: number;
  household?: { others: Account[]; policy: HouseholdPolicy };
  vix?: number;
  drawdown?: number; // Fractional decline from peak
};

export const invested = (m: Mix) => m.equity + m.bond + m.crypto;
export const total = (m: Mix) => m.cash + invested(m);
const valid = (n: number) => Number.isFinite(n) && n >= 0;
const percent = (n: number) => valid(n) && n <= 100;
const cents = (n: number) => Math.round(n * 100);
const price = (n: number) => n / 100;
const empty = (): Mix => ({ cash: 0, equity: 0, bond: 0, crypto: 0 });

export function policyIssue(policy: ContributionPolicy) {
  if (!policy?.weights || classes.some(c => !percent(policy.weights[c])) ||
      Math.abs(classes.reduce((sum, c) => sum + policy.weights[c], 0) - 100) > 1e-7) {
    return 'Investment targets must total 100%.';
  }
  if (!percent(policy.band)) return 'Enter a band from 0 to 100 percentage points.';
  if (!Array.isArray(policy.excluded) || policy.excluded.some(c => !classes.includes(c))) return 'Review the permitted classes.';
  if ('cashPercent' in policy && !percent(policy.cashPercent as number)) return 'Enter a cash target from 0% to 100%.';
  return null;
}

export function speculativeValue(d: RebalanceDetails) {
  return (d.assets ?? []).reduce((sum, a) => sum + (a.type !== 'cash' && isSpeculative(a) ? a.price * a.shares : 0), 0);
}

export function accountIssue(account: Account) {
  const { amounts, cap, floor, speculative } = account;
  if (![amounts.cash, amounts.equity, amounts.bond, amounts.crypto, floor, speculative].every(valid) ||
    !Number.isSafeInteger(cents(total(amounts))) || !Number.isSafeInteger(cents(floor)) ||
    !percent(account.cashPercent) || !valid(cap) || cap > 1 || speculative > invested(amounts) + .00001 ||
    speculative < amounts.crypto - .00001) return 'Review the balances, cash limits and speculative exposure.';
  return policyIssue(account.policy);
}

function mixCents(m: Mix) {
  return { equity: cents(m.equity), bond: cents(m.bond), crypto: cents(m.crypto), cash: cents(m.cash) };
}
function mixDollars(m: Mix) {
  return { equity: price(m.equity), bond: price(m.bond), crypto: price(m.crypto), cash: price(m.cash) };
}

// Give any fractional pennies to the largest remainders in stable class order.
// A band controls priority. Within each group use the size of the shortfall.
function distribute(gaps: Mix, priority: InvestmentClass[], budget: number) {
  const result = empty();
  for (const group of [priority, classes.filter(c => !priority.includes(c))]) {
    const demand = group.reduce((sum, c) => sum + gaps[c], 0);
    if (!demand || !budget) continue;
    const spend = Math.min(demand, budget);
    const portions = group.map(c => {
      const amount = spend * (gaps[c] / demand);
      result[c] = Math.floor(amount);
      budget -= result[c];
      return { c, remainder: amount - result[c] };
    });
    for (const { c } of portions.sort((a, b) => b.remainder - a.remainder)) {
      if (budget && result[c] < gaps[c]) { result[c]++; budget--; }
    }
  }
  return result;
}

function targets(policy: ContributionPolicy, balance: number, cash: number): Mix {
  const amount = Math.max(0, balance - cash);
  const result = { ...empty(), cash };
  const sum = classes.reduce((n, c) => n + policy.weights[c], 0);
  const fractions = classes.map(c => {
    const exact = amount * (policy.weights[c] / sum);
    result[c] = Math.floor(exact);
    return { c, remainder: exact - result[c] };
  });
  for (const { c } of fractions.sort((a, b) => b.remainder - a.remainder)) {
    if (invested(result) < amount) result[c]++;
  }
  return result;
}

export function projectContribution({ account, deposit, household, vix, drawdown }: Scenario) {
  const issue = accountIssue(account) || (household && policyIssue(household.policy));
  if (issue) throw new RangeError(issue);
  if (household && (!percent(household.policy.cashPercent) || !Array.isArray(household.policy.locations) ||
      household.policy.locations.some(rule => !rule || !classes.includes(rule.asset) || !rule.wrapper))) {
    throw new RangeError('Review the household cash target and account restrictions.');
  }
  const budget = cents(deposit);
  if (!valid(deposit) || !Number.isSafeInteger(budget) || Math.abs(budget / 100 - deposit) > 1e-8) {
    throw new RangeError('Enter a nonnegative deposit in dollars and cents.');
  }
  if (vix !== undefined && (!valid(vix) || vix === 0)) throw new RangeError('Enter a positive VIX index level.');
  if (drawdown !== undefined && (!valid(drawdown) || drawdown > 1)) throw new RangeError('Enter a drawdown from 0% to 100%.');

  const before = mixCents(account.amounts);
  const balance = total(before) + budget;
  const tilt = account.reserve ? 0 : cashTilt(account.cashPercent / 100, vix, drawdown);
  const floor = Math.max(account.reserve ? balance : 0, cents(account.floor));
  const targetCash = Math.min(balance, Math.max(floor, Math.round(balance * (account.cashPercent / 100 + tilt))));
  const target = targets(account.policy, balance, targetCash);
  const combined = { ...before };
  let householdTarget: Mix | undefined;
  let cashNeeded = Math.max(0, target.cash - before.cash);
  if (household) {
    const ids = new Set([account.id]);
    let otherProtected = 0;
    for (const other of household.others) {
      if (ids.has(other.id) || accountIssue(other)) throw new RangeError('Check the other selected accounts before comparing.');
      ids.add(other.id);
      const values = mixCents(other.amounts);
      for (const c of classes) combined[c] += values[c];
      combined.cash += values.cash;
      // A reserve shortfall in another wrapper cannot be covered by moving this deposit.
      otherProtected += other.reserve ? values.cash : Math.min(cents(other.floor), values.cash);
    }
    const all = total(combined) + budget;
    const baseCash = household.policy.cashPercent / 100;
    const householdTilt = account.reserve ? 0 : cashTilt(baseCash, vix, drawdown);
    const required = Math.min(all, Math.max(otherProtected + Math.min(balance, floor),
      Math.round(all * (baseCash + householdTilt))));
    householdTarget = targets(household.policy, all, required);
    // Other accounts' cash cannot meet the destination's own floor.
    cashNeeded = Math.max(cashNeeded, required - combined.cash);
  }
  if (!Number.isSafeInteger(total(combined) + budget)) throw new RangeError('These values exceed the supported range.');
  const available = Math.max(0, budget - cashNeeded);
  const gaps = empty();
  const blocked: InvestmentClass[] = [];
  const priority: InvestmentClass[] = [];
  for (const c of classes) {
    const localGap = target[c] - before[c];
    const groupGap = householdTarget ? householdTarget[c] - combined[c] : Infinity;
    if (account.policy.excluded.includes(c) || household?.policy.excluded.includes(c) ||
      household?.policy.locations.some(rule => rule.asset === c && (!account.wrapper || rule.wrapper === account.wrapper))) {
      blocked.push(c);
      continue;
    }
    gaps[c] = Math.max(0, Math.min(localGap, groupGap));
    if (localGap > invested(target) * account.policy.band / 100 ||
        (householdTarget && household && groupGap > invested(householdTarget) * household.policy.band / 100)) priority.push(c);
  }
  const changes = distribute(gaps, priority, available);
  // New equity and bond amounts are non-speculative. Existing speculative
  // holdings consume room even when they are classified as equity or bonds.
  const ordinary = invested(before) + changes.equity + changes.bond;
  const room = account.cap === 1 ? Infinity : Math.max(0, Math.floor(
    (account.cap * ordinary - cents(account.speculative)) / (1 - account.cap) + 1e-7));
  const capped = changes.crypto > room;
  if (capped) {
    changes.crypto = room;
    const extra = distribute({ ...gaps, equity: gaps.equity - changes.equity, bond: gaps.bond - changes.bond, crypto: 0 },
      priority, available - invested(changes));
    changes.equity += extra.equity;
    changes.bond += extra.bond;
  }
  changes.cash = budget - invested(changes);
  const plus = (m: Mix) => ({ cash: m.cash + changes.cash, equity: m.equity + changes.equity,
    bond: m.bond + changes.bond, crypto: m.crypto + changes.crypto });
  const after = plus(before);
  return {
    before: mixDollars(before), after: mixDollars(after), changes: mixDollars(changes), target: mixDollars(target),
    household: householdTarget && { before: mixDollars(combined), after: mixDollars(plus(combined)), target: mixDollars(householdTarget) },
    priority, blocked, capped, tilt, protectedCash: price(Math.min(before.cash, floor)),
    unprotectedCash: price(Math.max(0, before.cash - floor)), floorShortfall: price(Math.max(0, floor - after.cash)),
    residual: price(Math.max(0, changes.cash - cashNeeded)),
  };
}
