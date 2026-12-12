import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { BudgetPlan, CollegePlan, GlobalSettings, IncomePlan, Plan, RebalancePlan, SavingsPlan } from '@/types/chart';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { nextDollarContext } from '@/lib/nextDollarContext';
import { nextDollar, type Priority } from '@/lib/calculations/nextDollar';
import { calculateTaxes } from '@/lib/taxes/engine';
import { projectContribution } from '@/lib/calculations/contribution';
import { DEMO_PLANS, DEMO_SETTINGS } from '@/lib/demoEngine';

const settings: GlobalSettings = { ...DEMO_SETTINGS, activePlans: {}, incomes: [], returnRate: 0 };
const base = { planName: 'Source', membership: 'baseline' as const, lastUpdated: new Date(0) };
const budget: BudgetPlan = { ...base, id: 'b', planType: 'budget', details: {
  useGlobalSettings: false, monthlyTakeHome: 7000, lineItems: [
    { id: 'bill', bill: 'Spending', monthlyAmount: 6000, category: 'Other', company: '', payorId: 'Joint' }
  ]
} };
const modeled: BudgetPlan = { ...budget, details: { lineItems: budget.details.lineItems } };
const pay: IncomePlan = { ...base, planType: 'income', id: 'pay', details: {
  income: 120000, taxType: 'preTax', saveRate: .1, taxRate: 0, balance: 0, raiseRate: 0, returnRate: 0
} };
const goal: SavingsPlan = { ...base, planType: 'savings', id: 'goal', details: {
  goalType: 'income_stream', desiredIncome: 4824, currentAge: 55, retirementAge: 65, taxRate: 0, returnRate: 0,
  currentBalance: 0, useGlobalSettings: false
} };
const portfolio = DEMO_PLANS.find(p => p.planType === 'rebalance') as RebalancePlan;
const facts = (plans: Plan[], prefs = settings) => nextDollarContext(
  renderHook(() => useMasterCalculations()).result.current.calculateMasterData(plans, prefs)!, plans, prefs, '2026-12-12');
const payroll: Priority = { kind: 'payroll', amount: 500, eligible: true, jobId: 'pay' };
const target: Priority = { kind: 'goal', goalId: 'goal', funded: 1000, eligible: true };
const cash: Priority = { kind: 'liquidity', amount: 1500, eligible: true };
const debt: Priority = { kind: 'debt', amount: 500, balance: 425.12, eligible: true };
const account: Priority = { kind: 'account', amount: 500, eligible: true, accountId: portfolio.id };
const preview = (priorities: Priority[]) => ({ priorities, confirmed: true });
function proposal(row: ReturnType<typeof nextDollar>['outcomes'][number]) {
  if ('issue' in row) throw new Error(row.issue);
  return row.proposal;
}

it('limits $12,000 annual surplus to $1,000 monthly and honors ordering and debt balance', () => {
  const f = facts([budget]);
  expect(f.annualSurplus).toBe(12000);
  const r = nextDollar(f, preview([debt, cash]));
  expect(r.left).toBe(0);
  expect(r.outcomes.map(row => proposal(row).cost)).toEqual([425.12, 574.88]);
  const reversed = nextDollar(f, preview([cash, debt]));
  expect(proposal(reversed.outcomes[0]).cost).toBe(1000);
  expect(reversed.outcomes[1]).toHaveProperty('issue');
  expect(nextDollar({ ...f, annualSurplus: 12000.11 }, preview([cash])).capacity).toBe(1000);
});

it('never infers existing funding or eligibility from plans or contribution settings', () => {
  const f = facts([budget, goal, pay, portfolio]);
  expect(nextDollar(f, { confirmed: false, priorities: [target] }).outcomes).toEqual([]);
  const r = nextDollar(f, preview([{ ...target, funded: undefined }, { ...account, eligible: false }, payroll]));
  expect(r.outcomes.every(row => 'issue' in row)).toBe(true);
  expect(r.left).toBe(1000);
  expect(proposal(nextDollar(f, preview([target])).outcomes[0])).toMatchObject({ gross: 5, gap: 5, cost: 5, unmet: 0 });
});

it('attributes an explicitly mapped paycheck once and bridges observed net with an explicit rate', () => {
  const f = facts([budget, goal, pay]);
  const p = { ...preview([payroll]), payrollCeiling: 20000 };
  expect(nextDollar(f, p).outcomes[0]).toMatchObject({ issue: expect.stringMatching(/marginal/) });
  expect(proposal(nextDollar(f, { ...p, marginalRate: .24 }).outcomes[0])).toMatchObject({
    gross: 500, cost: 380, tax: 120, match: 0, annualRoom: 8000
  });
  const r = nextDollar(f, { ...p, marginalRate: 0, priorities: [{ ...target, funded: 0, jobId: pay.id }, payroll] });
  expect(proposal(r.outcomes[0]).gross).toBe(5);
  expect(r.outcomes[1]).toHaveProperty('issue');
  expect(r.left).toBe(995);
});

it('uses one filing unit and a shared annual payroll ceiling net of all scheduled employee deposits', () => {
  const spouse = { ...pay, id: 'spouse', details: { ...pay.details, income: 80000 } };
  const f = facts([modeled, pay, spouse]);
  const r = nextDollar(f, { ...preview([{ ...payroll, employeeCeiling: 24000 }, { ...payroll, employeeCeiling: 24000, jobId: 'spouse' }]), payrollCeiling: 29000 });
  expect(r.scheduled).toBe(20000);
  const [first, second] = r.outcomes.map(proposal);
  expect([first.gross, second.gross]).toEqual([500, 250]);
  expect(first.tax + second.tax).toBeCloseTo(
    (calculateTaxes(180000, 'MarriedJointly', 'TX', 2).totalTax - calculateTaxes(171000, 'MarriedJointly', 'TX', 2).totalTax) / 12);
  expect(first.cost + second.cost).toBe(600);
  expect(nextDollar(f, { ...preview([{ ...payroll, employeeCeiling: 24000 }]), payrollCeiling: 20000 }).outcomes[0]).toHaveProperty('issue');
});

it('separates match from cash and stops at remaining matching room', () => {
  const job = { ...pay, details: { ...pay.details, employerMatchRate: .5, employerMatchLimit: .12 } };
  const f = facts([modeled, job]);
  const r = nextDollar(f, { ...preview([{ ...payroll, matchOnly: true }]), payrollCeiling: 25000 });
  expect(proposal(r.outcomes[0])).toMatchObject({ gross: 200, tax: 20, cost: 180, match: 100 });
  expect(r.left).toBeCloseTo(r.capacity! - 180);
});

it('includes current match in funding and limits new gross plus match to the gap', () => {
  const job = { ...pay, details: { ...pay.details, saveRate: .05, employerMatchRate: .5, employerMatchLimit: .1 } };
  const r = nextDollar(facts([budget, job, goal]), { confirmed: true, marginalRate: 0, payrollCeiling: 25000,
    priorities: [{ ...target, funded: 0, jobId: job.id }] });
  expect(proposal(r.outcomes[0])).toMatchObject({ gap: 255, gross: 170, match: 85, unmet: 0 });
});

it('blocks unresolved income, missing bills, unavailable income, bad transfers and deficits', () => {
  const invalid = { ...budget, details: { ...budget.details, lineItems: [{ ...budget.details.lineItems[0], payrollTransferId: 'gone' }] } };
  for (const f of [facts([pay]), facts([modeled]), facts([invalid]), facts([budget, pay],
    { ...settings, activePlans: { incomeReplacements: [{ mode: 'whole', entityId: 'pay', replacesEntityId: 'missing' }] } }),
    facts([{ ...budget, details: { ...budget.details, monthlyTakeHome: 5000 } }])]) {
    expect(nextDollar(f, preview([cash]))).toMatchObject({ capacity: null, left: null, outcomes: [] });
  }
});

it('withholds a broken or unconfirmed goal without blocking unrelated uses', () => {
  const linked = { ...goal, details: { ...goal.details, linkedPortfolioIds: [portfolio.id] } };
  for (const f of [facts([budget, linked]), facts([budget, portfolio, linked, { ...linked, id: 'also' }])]) {
    const r = nextDollar(f, preview([{ ...target, accountId: portfolio.id }, debt]));
    expect(r.outcomes[0]).toHaveProperty('issue');
    expect(proposal(r.outcomes[1]).cost).toBe(425.12);
  }
});

it('previews the identical gross deposit in Portfolio, ignores variants and prevents duplicate account use', () => {
  const variant = { ...portfolio, id: 'alt', membership: 'variant' as const };
  const f = facts([budget, portfolio, variant]);
  const r = nextDollar(f, preview([{ ...account, accountId: variant.id }, account, account]));
  expect(r.outcomes[0]).toHaveProperty('issue');
  expect(proposal(r.outcomes[1]).allocation).toEqual(projectContribution({ account: f.accounts[0].account, deposit: 500 }));
  expect(r.outcomes[2]).toHaveProperty('issue');
  expect(r.left).toBe(500);
});

it('requires explicit education room and uses the remaining months of a dated goal', () => {
  const p: RebalancePlan = { ...portfolio, details: { ...portfolio.details, taxType: '529', assets: [], currentCash: 0, currentEquity: 0 } };
  const college: CollegePlan = { ...base, planType: 'college', id: 'goal', details: {
    calculationMode: 'goal', targetAmount: 12000, targetDollarBasis: 'enrollment', childAge: 16, collegeAge: 18, monthlyContribution: 500,
    projectionDate: '2025-12-01', linkedPortfolioIds: [p.id], currentBalance: 0, returnRate: 0
  } };
  const f = facts([budget, college, p]);
  expect(f.goals[0]).toMatchObject({ months: 12, required: 1000 });
  const destination = { ...target, accountId: p.id, funded: 0 };
  const r = nextDollar(f, preview([destination, { ...destination, room: 6000.11 }]));
  expect(r.outcomes[0]).toHaveProperty('issue');
  expect(proposal(r.outcomes[1])).toMatchObject({ gross: 500, unmet: 500 });
});

it('requires source limits for multiple jobs and applies the tighter annual ceiling', () => {
  const spouse = { ...pay, id: 'spouse', details: { ...pay.details, income: 80000 } };
  const f = facts([modeled, pay, spouse]);
  const r = nextDollar(f, { ...preview([payroll, { ...payroll, employeeCeiling: 13200.11 }]), payrollCeiling: 40000 });
  expect(r.outcomes[0]).toMatchObject({ issue: expect.stringMatching(/paycheck/) });
  expect(proposal(r.outcomes[1])).toMatchObject({ gross: 100, annualRoom: 1200.11 });
});

it('does not use mixed individual tax assumptions as verified joint capacity', () => {
  const spouse = { ...pay, id: 'spouse', details: { ...pay.details, useGlobalSettings: false } };
  expect(nextDollar(facts([modeled, pay, spouse]), preview([cash])).outcomes).toEqual([]);
  expect(nextDollar(facts([budget, pay, spouse]), preview([cash])).capacity).toBe(1000);
});

it('does not invent a tax effect for an after-tax payroll deduction', () => {
  const job: IncomePlan = { ...pay, details: { ...pay.details, taxType: 'postTax' } };
  const r = nextDollar(facts([budget, job]), { ...preview([payroll]), payrollCeiling: 15000 });
  expect(proposal(r.outcomes[0])).toMatchObject({ gross: 250, cost: 250, tax: 0, match: 0 });
});

it.each(['preTax', 'postTax'] as const)('permits direct bank deposits to %s with explicit room and no payroll assumptions', taxType => {
  const retirement: RebalancePlan = { ...portfolio, details: { ...portfolio.details, taxType } };
  for (const plans of [[budget, retirement], [modeled, pay, retirement]]) {
    const f = facts(plans);
    const bank: Priority = { ...account, channel: 'bank', room: 4800 };
    const r = nextDollar(f, preview([account, { ...account, channel: 'payroll' }, bank]));
    expect(r.outcomes[0]).toHaveProperty('issue');
    expect(r.outcomes[1]).toHaveProperty('issue');
    expect(proposal(r.outcomes[2])).toMatchObject({ gross: 400, cost: 400, tax: 0, match: 0 });
  }
});

it('propagates earlier simulated holdings into the next household allocation without mutating plans', () => {
  const second = { ...portfolio, id: 'p2' };
  const policy = { weights: { equity: 60, bond: 40, crypto: 0 }, cashPercent: 8, band: 2, locations: [], excluded: [] };
  const f = facts([budget, portfolio, second], { ...settings, householdPolicy: policy });
  const before = JSON.stringify(f);
  const r = nextDollar(f, preview([account, { ...account, accountId: second.id }]));
  const [a, b] = r.outcomes.map(row => proposal(row).allocation!);
  expect(b.household!.before).toEqual(a.household!.after);
  expect(JSON.stringify(f)).toEqual(before);
});
