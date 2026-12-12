import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';
import type { GlobalSettings, IncomePlan } from '@/types/chart';
import { buildStartingPlans, canStart, guestKey, previewStart, readGuestStart, startingDefaults } from '@/lib/startingPoint';
import { goalDraft, inclusion, jobDraft, retirementPreview } from '@/lib/dashboardPlans';
import { selectHousehold } from '@/lib/householdSelection';
import { createStartingPlans } from '@/lib/firebase/createStartingPlans';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';

const tx = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  runTransaction: (_db: unknown, work: (t: typeof tx) => Promise<void>) => work(tx)
}));

const settings: GlobalSettings = {
  currentAge: 55, retirementAge: 65, taxRate: 0, withdrawalRate: .04,
  returnRate: 0, inflationRate: 0, payors: ['Joint'], incomes: [{ payorId: 'Joint', amount: 0 }]
};
const date = new Date(2026, 11, 12);
const start = { ...startingDefaults(settings), income: '120000' };
const detailed = { ...start, spending: '4000', targets: { retirement: '402', home: '' } };
afterEach(() => {
  sessionStorage.removeItem(guestKey);
  vi.resetAllMocks();
});

describe('Build a household gradually', () => {
  it('needs one number and previews the original two percentage point change', () => {
    const result = previewStart(start, date);
    expect(result.plans).toEqual([result.pay]);
    expect(result.last.conservativeIncome / 12).toBeCloseTo(400);
    expect(result.end.conservativeIncome / 12).toBeCloseTo(480);
    expect(result.last.balance).toBeCloseTo(120000);
    expect(result.rows[0].takeHome / 12).toBeCloseTo(9000);
    expect(canStart([], settings)).toBe(true);
    expect(canStart(result.plans, settings)).toBe(false);
    expect(canStart([], { ...settings, incomes: [{ payorId: 'Joint', amount: 1000 }] })).toBe(false);
    expect(canStart([], { ...settings, activePlans: { incomePlanIds: ['old'] } })).toBe(false);
  });

  it('retains priorities without inventing targets, and keeps a priced target out of spending', () => {
    const { plans, pay, needs } = previewStart({ ...detailed, frequency: 'monthly', income: '10000' }, date);
    expect(plans).toHaveLength(3);
    expect(pay.details.priorities).toEqual(['retirement', 'home']);
    expect(goalDraft('home', pay, settings).details).toMatchObject({ timelineYears: 5, targetAmount: 0 });
    expect(needs[0].required).toBeCloseTo(1005);
    const data = useMasterCalculations().calculateMasterData(plans, { ...settings, currentAge: 25 })!;
    expect(data.waterfall.netCashFlow / 12).toBeCloseTo(5000);
    expect(data.trajectory[10].savingsBalance).toBeCloseTo(120000);
    expect(retirementPreview(data.selected, settings, 2026)?.gap).toBeCloseTo(5);
  });

  it('distinguishes explicit zero from missing information and caps the alternate rate', () => {
    const result = previewStart({ ...start, income: '0', spending: '0', saving: '99' }, date);
    expect(result.extra).toBe(1);
    expect(result.plans).toHaveLength(2);
    expect(result.last.balance).toBe(0);
    for (const patch of [{ income: '' }, { income: '-1' }, { growth: '-100' }, { retireAt: '55' }, { saving: '101' }]) {
      expect(() => previewStart({ ...start, ...patch }, date)).toThrow();
    }
  });

  it('keeps dated goals independent and never debits them as transfers', () => {
    const { plans, needs } = previewStart({ ...start, targets: { reserve: '1200', home: '30000' } }, date);
    expect(needs.map(n => n.required)).toEqual([100, 500]);
    expect(useMasterCalculations().calculateMasterData(plans, settings)?.waterfall.takeHome).toBe(108000);
  });

  it('only compares an explicit pair on matching schedules', () => {
    const { plans } = buildStartingPlans(detailed, date);
    const selected = selectHousehold(plans);
    const g = selected.savings[0].details;
    g.comparisonIncomeId = undefined;
    expect(retirementPreview(selected, settings, 2026)?.gap).toBeNull();
    g.comparisonIncomeId = selected.income[0].id;
    g.returnRate = .07;
    expect(retirementPreview(selected, settings, 2026)?.gap).toBeNull();
    g.returnRate = 0;
    selected.income[0].details.raiseRate = .03;
    expect(retirementPreview(selected, settings, 2026)?.gap).toBeNull();
  });

  it('requires explicit replacement and allows a second job, excluding scenarios', () => {
    const { plans, pay } = buildStartingPlans(detailed, date);
    const draft = jobDraft(pay);
    expect(draft.id).toBe('new');
    expect(draft.membership).toBeUndefined();
    expect(draft.details).toMatchObject({ income: 120000, householdEstimate: false, priorities: ['retirement', 'home'] });
    const job: IncomePlan = { ...draft, id: 'job', membership: 'standalone',
      details: { ...draft.details, income: 84000 } };
    const side = { ...job, id: 'second' };
    const all = [...plans, job, side];
    const initial = selectHousehold(all);
    expect(initial.income).toEqual([pay]);
    expect(inclusion({ ...job, membership: 'variant' }, initial)).toBeNull();
    const replacement = inclusion(job, initial)!;
    const oneJob = selectHousehold(all, replacement.patch);
    expect(oneJob.income).toEqual([job]);
    expect(retirementPreview(oneJob, settings, 2026)?.gap).toBeNull();
    const both = selectHousehold(all, inclusion(side, oneJob)!.patch);
    expect(both.income).toEqual([job, side]);
    expect(selectHousehold(all, inclusion(pay, both)!.patch).income).toEqual([pay]);
    const conflict = selectHousehold(all, { incomePlanIds: [job.id, pay.id] });
    expect(conflict.income).toEqual([job]);
    expect(conflict.issues.join(' ')).toMatch(/entire household estimate/);
  });

  it('reconstructs guest plans from deliberate tab storage only', () => {
    previewStart(start, date);
    expect(readGuestStart()).toBeNull();
    sessionStorage.setItem(guestKey, JSON.stringify({ input: start, date }));
    expect(readGuestStart()?.plans).toEqual(buildStartingPlans(start, date).plans);
    sessionStorage.setItem(guestKey, 'invalid');
    expect(readGuestStart()).toBeNull();
  });
});

describe('Creating the first saved household', () => {
  const db = {} as Firestore;
  const { plans } = buildStartingPlans(detailed, date);
  it('checks every destination before writing the batch of editable plans', async () => {
    tx.get.mockResolvedValue({ exists: () => false, data: () => undefined });
    await createStartingPlans(db, 'user', plans, () => true);
    expect(tx.get).toHaveBeenCalledTimes(4);
    expect(tx.set).toHaveBeenCalledTimes(3);
    expect(tx.set.mock.invocationCallOrder[0]).toBeGreaterThan(tx.get.mock.invocationCallOrder[3]);
    expect(tx.set).toHaveBeenCalledWith('users/user/plans/starter-income', expect.objectContaining({
      membership: 'baseline', planType: 'income', userId: 'user'
    }));
  });
  it('refuses to overwrite a document or cross profiles during the read', async () => {
    tx.get.mockResolvedValue({ exists: () => false, data: () => undefined }).mockResolvedValueOnce({ exists: () => true, data: () => ({ planType: 'income' }) });
    await expect(createStartingPlans(db, 'user', plans, () => true)).rejects.toThrow(/already exist/);
    await expect(createStartingPlans(db, 'user', plans, vi.fn().mockReturnValueOnce(true).mockReturnValue(false)))
      .rejects.toThrow(/changed/);
    expect(tx.set).not.toHaveBeenCalled();
  });
});

describe('Restarting a cleared household', () => {
  const cleared = { incomePlanIds: [], incomePlanId: '', budgetPlanId: '', savingsPlanIds: [],
    savingsPlanId: '', housePlanId: '', collegePlanIds: [], portfolioPlanId: '' };
  const db = {} as Firestore;
  const { plans } = buildStartingPlans(detailed, date);

  it('only restarts after all existing selections, income and library entries are cleared', () => {
    expect(canStart([], { ...settings, activePlans: cleared })).toBe(true);
    expect(canStart([], { ...settings, activePlans: { ...cleared, savingsPlanId: 'old' } })).toBe(false);
    expect(canStart([], { ...settings, activePlans: { ...cleared, collegePlanIds: ['old'] } })).toBe(false);
    expect(canStart(plans, { ...settings, activePlans: cleared })).toBe(false);
    expect(selectHousehold(plans, cleared).income).toEqual([]);
  });

  it('selects only generated baselines with the same transaction and preserves other empty categories', async () => {
    const stored = { ...settings, activePlans: cleared };
    tx.get.mockImplementation(async (path: string) => ({
      exists: () => path.endsWith('/settings/global'), data: () => path.endsWith('/settings/global') ? stored : undefined
    }));
    await createStartingPlans(db, 'user', plans, () => true);
    const call = tx.set.mock.calls.find(([path]) => path === 'users/user/settings/global')!;
    expect(call).toEqual(['users/user/settings/global', { activePlans: {
      incomePlanIds: ['starter-income'], savingsPlanIds: ['starter-retirement'], budgetPlanId: 'starter-budget'
    } }, { merge: true }]);
    const picked = selectHousehold(plans, { ...stored.activePlans, ...call[1].activePlans });
    expect([picked.income[0].id, picked.budget?.id, picked.savings[0].id]).toEqual(plans.map(p => p.id));
    expect(stored.activePlans).toEqual(cleared);
  });

  it('preserves selections changed by another tab while setup is open', async () => {
    tx.get.mockImplementation(async (path: string) => ({
      exists: () => path.endsWith('/settings/global'),
      data: () => path.endsWith('/settings/global') ? { activePlans: { incomePlanIds: ['a'] } } : undefined
    }));
    await expect(createStartingPlans(db, 'user', plans, () => true)).rejects.toThrow(/changed during setup/);
    expect(tx.set).not.toHaveBeenCalled();
  });
});
