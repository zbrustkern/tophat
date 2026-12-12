import type { ContributionPolicy, GlobalSettings, HouseholdPolicy, Plan, RebalancePlan } from '@/types/chart';
import { selectHousehold } from './householdSelection';
import { householdGoal, type FundingSource } from './goalFunding';
import { classes, type Account, total, speculativeValue } from './calculations/contribution';
import { portfolioModel, defaultSpeculativeCap } from './calculations/portfolio';
import { todayDate } from './calculations/college';

function percentages(equity: number, bond: number, crypto: number) {
  const sum = equity + bond + crypto;
  const equityPoints = sum ? Math.round(equity / sum * 10000) : 10000;
  const cryptoPoints = sum ? Math.min(10000 - equityPoints, Math.round(crypto / sum * 10000)) : 0;
  return { equity: equityPoints / 100, bond: (10000 - equityPoints - cryptoPoints) / 100, crypto: cryptoPoints / 100 };
}

// Seed a policy from position targets without persisting a second copy on read.
export function contributionAccount(plan: RebalancePlan, asOf = todayDate()): Account {
  const d = plan.details;
  const model = portfolioModel({ ...d, useVixOverlay: false }, asOf);
  const { amounts, allocation } = model;
  const weights = { equity: 0, bond: 0, crypto: 0 };
  const holdings = d.assets?.filter(a => a.type !== 'cash') ?? [];
  allocation?.positions.forEach(({ weight }, index) => {
    const type = holdings[index].type;
    if (type !== 'cash') weights[type] += weight;
  });
  const policy: ContributionPolicy = d.contributionPolicy ?? {
    weights: percentages(weights.equity, weights.bond, weights.crypto),
    band: 2, excluded: []
  };
  return {
    id: plan.id, name: plan.planName, wrapper: d.taxType, policy,
    amounts: { cash: amounts.cash, equity: amounts.equity, bond: amounts.bond, crypto: amounts.crypto },
    speculative: speculativeValue(d), cap: d.speculativeCap ?? defaultSpeculativeCap,
    cashPercent: 100 * (allocation?.base ?? d.cashTarget ?? 0),
    reserve: d.portfolioPurpose === 'Cash Reserve', floor: d.cashFloor ?? 0
  };
}

export function defaultHouseholdPolicy(accounts: Account[]): HouseholdPolicy {
  let balance = 0, cash = 0;
  const desired = { equity: 0, bond: 0, crypto: 0 };
  for (const a of accounts) {
    const value = total(a.amounts);
    const cashTarget = a.reserve ? value : Math.min(value, Math.max(a.floor, value * a.cashPercent / 100));
    balance += value;
    cash += cashTarget;
    for (const c of classes) desired[c] += (value - cashTarget) * a.policy.weights[c] / 100;
  }
  return { weights: percentages(desired.equity, desired.bond, desired.crypto), band: 2,
    cashPercent: balance ? Number((cash / balance * 100).toFixed(4)) : 0, excluded: [], locations: [] };
}

// Assign integer cents once across the linked accounts. With no opening
// principal, normalize the explicit claims instead of assuming equal amounts.
function milestoneShare(sources: FundingSource[], goalId: string, accountId: string, target: number, opening: number) {
  const rows = sources.flatMap(source => {
    const share = source.claims.find(c => c.goal.id === goalId)?.share;
    return share ? [{ id: source.account.id, weight: opening > 0 ? share * source.available : share }] : [];
  }).sort((a, b) => a.id.localeCompare(b.id));
  const sum = rows.reduce((n, row) => n + row.weight, 0);
  const cents = Math.ceil(target * 100 - 1e-7);
  let through = 0;
  for (const row of rows) {
    const prior = through;
    through += row.weight;
    if (row.id === accountId) return (Math.round(cents * through / sum) - Math.round(cents * prior / sum)) / 100;
  }
  return 0;
}

export type Withdrawal = { name: string; months: number; amount: number | null };
export function contributionContext(plan: RebalancePlan, plans: Plan[], settings: GlobalSettings | null, asOf = todayDate()) {
  const local = contributionAccount(plan, asOf);
  const selected = settings && selectHousehold(plans.map(p => p.id === plan.id ? plan : p),
    settings.activePlans, settings.goalShares);
  const selectedHere = selected?.portfolios.some(p => p.id === plan.id);
  const warnings: string[] = [];
  const withdrawals: Withdrawal[] = [];
  // Keep the selected account's goal protections in both comparison modes.
  const accounts = selectedHere && selected && settings ? selected.portfolios.map(p => {
    const a = contributionAccount(p, asOf);
    const source = selected.funding.find(s => s.account.id === p.id);
    if (!source) return a;
    for (const { goal, share } of source.claims) {
      if (share === 0) continue;
      const funding = householdGoal(goal, selected.funding, settings);
      if (funding.months == null || funding.target == null || funding.opening == null || share == null) {
        if (p.id === plan.id) warnings.push(goal.planName + ' · ' + (funding.error || 'Check goal shares.'));
        a.reserve = true;
        continue;
      }
      let months = funding.months;
      if (goal.planType === 'college' && goal.details.projectionDate) {
        const start = goal.details.projectionDate;
        months = Math.max(0, months - (Number(asOf.slice(0, 4)) - Number(start.slice(0, 4))) * 12
          - Number(asOf.slice(5, 7)) + Number(start.slice(5, 7)));
      }
      // A designated reserve already protects the entire deposit. Its own
      // emergency goal must not add the same liability to the floor again.
      if (months > 12 || a.reserve) {
        if (p.id === plan.id) withdrawals.push({ name: goal.planName, months, amount: null });
        continue;
      }
      const assigned = share * source.available;
      // Reserve only this account's share of the need. A retirement balance
      // is a capital target, so protect its assigned principal at the milestone.
      const amount = goal.planType === 'savings' && goal.details.goalType === 'income_stream'
        ? assigned : milestoneShare(selected.funding, goal.id, p.id, funding.target, funding.opening);
      const protectedAmount = Math.ceil(amount * 100 - 1e-7) / 100;
      a.floor += protectedAmount;
      if (p.id === plan.id) withdrawals.push({ name: goal.planName, months, amount: protectedAmount });
    }
    return a;
  }) : [];
  const account = accounts.find(a => a.id === plan.id) ?? local;
  const household = accounts.length ? {
    others: accounts.filter(a => a.id !== plan.id),
    policy: settings?.householdPolicy ?? defaultHouseholdPolicy(accounts)
  } : undefined;
  return { account, household, warnings, withdrawals, asOf, floor: local.floor,
    useHousehold: Boolean(household && settings?.householdPolicy), vix: plan.details.mockVix,
    flat: !plan.details.assets?.length, savedDeposit: plan.details.monthlyContribution };
}
export type ContributionContext = ReturnType<typeof contributionContext>;
