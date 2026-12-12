import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveCommitment } from '@/lib/saveCommitment';
import { defaultSettings } from '@/lib/defaultSettings';
import type { GlobalSettings, HouseholdCommitment, Plan } from '@/types/chart';

const fixture = vi.hoisted(() => ({
  db: {} as object | undefined,
  get: vi.fn(), set: vi.fn(), run: vi.fn(),
  documents: new Map<string, Record<string, unknown>>(),
  commitError: null as Error | null,
}));
vi.mock('@/lib/firebase/clientApp', () => ({ get db() { return fixture.db; } }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  runTransaction: (_db: unknown, callback: unknown) => fixture.run(callback),
}));

const settingsPath = 'users/alice/settings/global';
const planPath = (id: string) => `users/alice/plans/${id}`;
const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const job: Plan = {
  id: 'job', planName: 'Salary', planType: 'income', membership: 'baseline', lastUpdated: new Date(0),
  details: { income: 120000, raiseRate: 0, saveRate: .1, balance: 0, taxRate: .24, returnRate: .07 },
};
const budget: Plan = { id: 'budget', planName: 'Bills', planType: 'budget', lastUpdated: new Date(0),
  details: { lineItems: [], monthlyTakeHome: 7000 } };
const account: Plan = { id: 'account', planName: 'Retirement', planType: 'rebalance', lastUpdated: new Date(0),
  details: { currentCash: 0, currentEquity: 0, targetAnnualReturn: .07, initialPrincipal: 1000,
    monthlyContribution: 100, mockVix: 20, monthsElapsed: 0 } };
const settings = (): GlobalSettings => copy({ ...defaultSettings,
  activePlans: { incomePlanIds: ['job'], budgetPlanId: 'budget', portfolioPlanIds: ['account'] } });
const record = (): HouseholdCommitment => ({ proposalId: 'proposal-1', label: 'Retirement deposit',
  kind: 'deposit', status: 'active', effectiveDate: '2027-01-01', channel: 'payroll', sourceId: 'job',
  destinationAccountId: 'account', grossMonthly: 250, matchMonthly: 125, preTax: true });
const args = () => ({ scope: { kind: 'account' as const, key: 'account:alice', uid: 'alice' },
  isCurrentScope: () => true, settings: settings(), plans: copy([job, budget, account]), record: record() });
const current = () => fixture.documents.get(settingsPath)!;
const latestSettings = () => ({ ...settings(), ...copy(current()) }) as GlobalSettings;
function savedPlan(plan: Plan) {
  const { id, ...data } = copy(plan);
  fixture.documents.set(planPath(id), data);
}
type Transaction = { get: typeof fixture.get; set: typeof fixture.set };
type Work = (transaction: Transaction) => Promise<void>;

beforeEach(() => {
  vi.clearAllMocks();
  fixture.db = {};
  fixture.commitError = null;
  fixture.documents.clear();
  fixture.documents.set(settingsPath, copy(settings()) as unknown as Record<string, unknown>);
  [job, budget, account].forEach(savedPlan);
  fixture.get.mockImplementation(async (path: string) => {
    const data = fixture.documents.get(path);
    const snapshot = data === undefined ? undefined : copy(data);
    return { exists: () => snapshot !== undefined, data: () => snapshot };
  });
  fixture.run.mockImplementation(async (work: Work) => {
    const pending: [string, Record<string, unknown>][] = [];
    await work({ get: fixture.get, set: vi.fn((path: string, patch: Record<string, unknown>, options: unknown) => {
      fixture.set(path, patch, options);
      pending.push([path, copy(patch)]);
    }) });
    if (fixture.commitError) throw fixture.commitError;
    pending.forEach(([path, patch]) => fixture.documents.set(path, { ...fixture.documents.get(path), ...patch }));
  });
});

describe('commitment persistence', () => {
  it('reads every supplied nonvariant plan and writes exactly one settings merge patch', async () => {
    const input = args();
    input.plans.push({ ...job, id: 'variant', membership: 'variant', sourcePlanId: 'job' });
    const before = copy(Array.from(fixture.documents));
    await saveCommitment(input);
    expect(fixture.get.mock.calls.map(([path]) => path)).toEqual([
      settingsPath, planPath('job'), planPath('budget'), planPath('account'),
    ]);
    expect(fixture.set).toHaveBeenCalledOnce();
    expect(fixture.set).toHaveBeenCalledWith(settingsPath,
      { commitments: [record()], commitmentVersion: 1 }, { merge: true });
    expect(fixture.set.mock.invocationCallOrder[0]).toBeGreaterThan(fixture.get.mock.invocationCallOrder.at(-1)!);
    expect(Array.from(fixture.documents).filter(([path]) => path !== settingsPath)).toEqual(
      before.filter(([path]) => path !== settingsPath));
    expect(current().activePlans).toEqual(input.settings.activePlans);
    expect(input.settings).toEqual(settings());
  });

  it.each(['absent document', 'partial document'])('compares %s using the shared defaults', async mode => {
    if (mode === 'absent document') fixture.documents.delete(settingsPath);
    else fixture.documents.set(settingsPath, { taxRate: defaultSettings.taxRate });
    await saveCommitment({ ...args(), settings: copy(defaultSettings) });
    expect(current()).toMatchObject({ commitments: [record()], commitmentVersion: 1 });
  });

  it('canonicalizes nested object key order and omitted optional fields', async () => {
    const input = args();
    input.settings.activePlans = { portfolioPlanIds: ['account'], budgetPlanId: 'budget', incomePlanIds: ['job'] };
    input.settings.commitments = [];
    input.settings.commitmentVersion = 0;
    input.record.endDate = undefined;
    input.plans[0].details = { ...job.details, payorId: undefined };
    fixture.documents.set(planPath('job'), { ...fixture.documents.get(planPath('job')),
      details: Object.fromEntries(Object.entries(job.details).reverse()), lastUpdated: 'different timestamp' });
    await saveCommitment(input);
    expect(fixture.set).toHaveBeenCalledOnce();
    expect((current().commitments as HouseholdCommitment[])[0]).not.toHaveProperty('endDate');
  });

  it.each(['formData', 'nested'])('reads legacy %s details within the transaction', async storage => {
    const data = fixture.documents.get(planPath('job'))!;
    delete data.details;
    if (storage === 'formData') data.formData = job.details;
    else {
      data.details = {};
      data.formData = {};
      fixture.documents.set(`${planPath('job')}/details/main`, copy({ ...job.details }));
    }
    await saveCommitment(args());
    expect(fixture.set).toHaveBeenCalledOnce();
    expect(fixture.get.mock.calls.some(([path]) => path.endsWith('/details/main'))).toBe(storage === 'nested');
  });

  it('gives inline details precedence over legacy details', async () => {
    fixture.documents.get(planPath('job'))!.formData = { income: 1 };
    await saveCommitment(args());
    expect(fixture.set).toHaveBeenCalledOnce();
  });

  it.each([
    ['revision', { commitmentVersion: 1 }],
    ['tax rate', { taxRate: .31 }],
    ['selection', { activePlans: { incomePlanIds: [] } }],
    ['income assumptions', { incomes: [{ payorId: 'Person 1', amount: 12000 }] }],
    ['goal shares', { goalShares: [{ accountId: 'account', goalId: 'goal', share: .5 }] }],
    ['commitments without a revision update', { commitments: [{ ...record(), proposalId: 'other' }] }],
  ])('rejects stale %s without touching the baseline', async (_name, patch) => {
    fixture.documents.set(settingsPath, { ...current(), ...patch });
    const before = copy(Array.from(fixture.documents));
    await expect(saveCommitment(args())).rejects.toThrow(/settings changed/);
    expect(fixture.set).not.toHaveBeenCalled();
    expect(Array.from(fixture.documents)).toEqual(before);
  });

  it.each([
    ['details', { details: { ...budget.details, monthlyTakeHome: 6000 } }],
    ['name', { planName: 'Changed bills' }],
    ['membership', { membership: 'variant' }],
    ['source identity', { sourcePlanId: 'another-source' }],
    ['type', { planType: 'income' }],
  ])('rejects changed %s in an indirectly relevant source plan', async (_name, patch) => {
    fixture.documents.set(planPath('budget'), { ...fixture.documents.get(planPath('budget')), ...patch });
    await expect(saveCommitment(args())).rejects.toThrow(/source plan changed/);
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it('rejects removed parent plans even if an orphaned legacy subdocument remains', async () => {
    fixture.documents.delete(planPath('job'));
    fixture.documents.set(`${planPath('job')}/details/main`, copy({ ...job.details }));
    await expect(saveCommitment(args())).rejects.toThrow(/source plan was removed/);
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it.each([true, false])('rejects changed or missing legacy details (exists: %s)', async exists => {
    delete fixture.documents.get(planPath('job'))!.details;
    if (exists) fixture.documents.set(`${planPath('job')}/details/main`, { ...job.details, income: 1 });
    await expect(saveCommitment(args())).rejects.toThrow(/source plan changed/);
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it('accepts an identical retry without a write, even after revision/settings changes and source deletion', async () => {
    const input = args();
    await saveCommitment(input);
    fixture.documents.set(settingsPath, { ...current(), commitmentVersion: 7, taxRate: .4 });
    fixture.documents.delete(planPath('job'));
    fixture.get.mockClear();
    await saveCommitment(input);
    expect(fixture.set).toHaveBeenCalledOnce();
    expect(fixture.get).toHaveBeenCalledOnce();
    expect(fixture.get).toHaveBeenCalledWith(settingsPath);
    expect(current().commitmentVersion).toBe(7);
  });

  it.each(['grossMonthly', 'label', 'sourceId', 'effectiveDate', 'destinationAccountId'] as const)(
    'rejects a conflicting same-ID retry with changed %s', async field => {
      await saveCommitment(args());
      const conflict = { ...record(), [field]: field === 'grossMonthly' ? 500 :
        field === 'effectiveDate' ? '2027-02-01' : 'different' };
      await expect(saveCommitment({ ...args(), record: conflict })).rejects.toThrow(/conflicting/);
      await expect(saveCommitment({ ...args(), record: conflict, reverse: true })).rejects.toThrow(/conflicting/);
      expect(fixture.set).toHaveBeenCalledOnce();
    });

  it('reverses once after source deletion, retains a tombstone, and never resurrects on an acceptance retry', async () => {
    const original = args();
    await saveCommitment(original);
    fixture.documents.delete(planPath('job'));
    const reversal = { ...original, settings: latestSettings(), reverse: true };
    fixture.get.mockClear();
    await saveCommitment(reversal);
    expect(fixture.get).toHaveBeenCalledOnce();
    expect(fixture.get).toHaveBeenCalledWith(settingsPath);
    const tombstone = { ...record(), status: 'reversed' };
    expect(fixture.set).toHaveBeenLastCalledWith(settingsPath,
      { commitments: [tombstone], commitmentVersion: 2 }, { merge: true });
    await saveCommitment(reversal);
    await saveCommitment({ ...reversal, record: { ...record(), status: 'reversed' } });
    await saveCommitment(original);
    expect(fixture.set).toHaveBeenCalledTimes(2);
    expect(current().commitments).toEqual([tombstone]);
    expect(current().commitmentVersion).toBe(2);
  });

  it('rejects reversal of an unknown ID and reversal against a stale baseline', async () => {
    await expect(saveCommitment({ ...args(), reverse: true })).rejects.toThrow(/no longer exists/);
    expect(fixture.set).not.toHaveBeenCalled();
    await saveCommitment(args());
    await expect(saveCommitment({ ...args(), reverse: true })).rejects.toThrow(/settings changed/);
    expect(fixture.set).toHaveBeenCalledOnce();
  });

  it('preserves other records and caps history at 100 including tombstones', async () => {
    const history = Array.from({ length: 99 }, (_, i) => ({ ...record(), proposalId: `old-${i}`,
      status: 'reversed' as const }));
    fixture.documents.set(settingsPath, { ...current(), commitments: history, commitmentVersion: 20 });
    await saveCommitment({ ...args(), settings: latestSettings() });
    expect(current().commitments).toEqual([...history, record()]);
    await expect(saveCommitment({ ...args(), settings: latestSettings(),
      record: { ...record(), proposalId: 'over-limit' } })).rejects.toThrow(/limit is 100/);
    await saveCommitment({ ...args(), settings: latestSettings(), reverse: true });
    await saveCommitment(args());
    expect((current().commitments as HouseholdCommitment[])).toHaveLength(100);
    expect((current().commitments as HouseholdCommitment[]).slice(0, 99)).toEqual(history);
    expect(current().commitmentVersion).toBe(22);
    expect(fixture.set).toHaveBeenCalledTimes(2);
  });

  it.each(['job', 'withdrawal', 'deposit', 'debt', 'liquidity'] as const)(
    'stores the supplied %s amount without annualizing or multiplying it', async kind => {
      const proposal = { ...record(), kind, grossMonthly: 10000 };
      await saveCommitment({ ...args(), record: proposal });
      expect(current().commitments).toEqual([proposal]);
    });

  it.each(['loading', 'guest', 'demo'] as const)('rejects %s scope before any reads', async kind => {
    await expect(saveCommitment({ ...args(), scope: { kind, key: kind } })).rejects.toThrow(/authenticated account/);
    expect(fixture.run).not.toHaveBeenCalled();
  });

  it('requires a valid account identity, current guard, and cloud connection', async () => {
    await expect(saveCommitment({ ...args(), scope: { kind: 'account', key: 'account:bob', uid: 'alice' } }))
      .rejects.toThrow(/authenticated account/);
    await expect(saveCommitment({ ...args(), isCurrentScope: () => false })).rejects.toThrow(/profile changed/);
    fixture.db = undefined;
    await expect(saveCommitment(args())).rejects.toThrow(/unavailable/);
    expect(fixture.run).not.toHaveBeenCalled();
  });

  it.each([settingsPath, planPath('job'), `${planPath('job')}/details/main`, planPath('account')])(
    'rejects a profile switch during the read of %s', async switchedPath => {
      if (switchedPath.endsWith('/details/main')) {
        delete fixture.documents.get(planPath('job'))!.details;
        fixture.documents.set(switchedPath, copy({ ...job.details }));
      }
      let active = true;
      const originalGet = fixture.get.getMockImplementation()!;
      fixture.get.mockImplementation(async (path: string) => {
        const snapshot = await originalGet(path);
        if (path === switchedPath) active = false;
        return snapshot;
      });
      const before = copy(Array.from(fixture.documents));
      await expect(saveCommitment({ ...args(), isCurrentScope: () => active })).rejects.toThrow(/profile changed/);
      expect(fixture.set).not.toHaveBeenCalled();
      expect(Array.from(fixture.documents)).toEqual(before);
    });

  it('checks the scope before the first read in a delayed transaction callback', async () => {
    let active = true;
    fixture.run.mockImplementation(async (work: Work) => {
      active = false;
      await work({ get: fixture.get, set: fixture.set });
    });
    await expect(saveCommitment({ ...args(), isCurrentScope: () => active })).rejects.toThrow(/profile changed/);
    expect(fixture.get).not.toHaveBeenCalled();
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it('rechecks the scope on transaction retries', async () => {
    let active = true;
    fixture.run.mockImplementation(async (work: Work) => {
      await work({ get: fixture.get, set: vi.fn() }); // Discard the conflicted attempt.
      active = false;
      await work({ get: fixture.get, set: fixture.set });
    });
    await expect(saveCommitment({ ...args(), isCurrentScope: () => active })).rejects.toThrow(/profile changed/);
    expect(fixture.set).not.toHaveBeenCalled();
    expect(current()).not.toHaveProperty('commitments');
  });

  it('handles a concurrently accepted identical proposal when Firestore retries', async () => {
    fixture.run.mockImplementation(async (work: Work) => {
      await work({ get: fixture.get, set: vi.fn() });
      fixture.documents.set(settingsPath, { ...current(), commitments: [record()], commitmentVersion: 1 });
      await work({ get: fixture.get, set: fixture.set });
    });
    await saveCommitment(args());
    expect(fixture.set).not.toHaveBeenCalled();
    expect(current().commitments).toEqual([record()]);
    expect(current().commitmentVersion).toBe(1);
  });

  it('captures the proposal and expected baseline before async reads', async () => {
    const input = args();
    const originalGet = fixture.get.getMockImplementation()!;
    fixture.get.mockImplementation(async (path: string) => {
      input.record.grossMonthly = 999;
      input.settings.taxRate = .5;
      input.plans[0].planName = 'Mutated';
      return originalGet(path);
    });
    await saveCommitment(input);
    expect(current().commitments).toEqual([record()]);
  });

  it.each(['settings read', 'plan read', 'commit'])('propagates %s failure and leaves the baseline intact', async failure => {
    const before = copy(Array.from(fixture.documents));
    if (failure === 'commit') fixture.commitError = new Error('permission denied');
    else {
      const originalGet = fixture.get.getMockImplementation()!;
      fixture.get.mockImplementation(async (path: string) => {
        if (path === (failure === 'settings read' ? settingsPath : planPath('budget'))) throw new Error('permission denied');
        return originalGet(path);
      });
    }
    await expect(saveCommitment(args())).rejects.toThrow(/permission denied/);
    expect(Array.from(fixture.documents)).toEqual(before);
    if (failure !== 'commit') expect(fixture.set).not.toHaveBeenCalled();
  });

  it.each([
    { proposalId: '' }, { label: ' ' }, { sourceId: '' }, { kind: 'trade' }, { channel: 'broker' },
    { status: 'reversed' }, { grossMonthly: 0 }, { grossMonthly: -1 }, { grossMonthly: NaN },
    { grossMonthly: Infinity }, { grossMonthly: '100' }, { grossMonthly: Number.MAX_SAFE_INTEGER },
    { effectiveDate: '2027-02-29' }, { effectiveDate: '2027-13-01' }, { effectiveDate: '2027-1-1' },
    { effectiveDate: '0000-01-01' }, { endDate: '2026-12-31' }, { endDate: 'invalid' },
    { matchMonthly: -1 }, { observedNet: NaN }, { marginalRate: 1.01 }, { marginalRate: -1 },
    { preTax: 'yes' }, { allocation: { cash: 1 } },
    { allocation: { cash: 0, equity: -1, bond: 0, crypto: 0 } }, { destinationAccountId: 'a/b' },
    { goalId: '' }, { extraField: 'unsupported' },
  ])('rejects malformed commitment input %j before reading', async patch => {
    await expect(saveCommitment({ ...args(), record: { ...record(), ...patch } as HouseholdCommitment }))
      .rejects.toThrow(/commitment/i);
    expect(fixture.run).not.toHaveBeenCalled();
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it('accepts a leap day, explicit zero optional amounts, and a complete allocation', async () => {
    const proposal = { ...record(), effectiveDate: '2028-02-29', endDate: '2028-03-01',
      matchMonthly: 0, observedNet: 0, marginalRate: 0, allocation: { cash: 0, equity: 250, bond: 0, crypto: 0 } };
    await saveCommitment({ ...args(), record: proposal });
    expect(current().commitments).toEqual([proposal]);
  });

  it.each([-1, 1.1, null, '1', NaN, Number.MAX_SAFE_INTEGER + 1])('rejects invalid stored revision %s', async version => {
    fixture.documents.set(settingsPath, { ...current(), commitmentVersion: version });
    await expect(saveCommitment(args())).rejects.toThrow(/version/);
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it('rejects revision overflow and corrupt or duplicate history', async () => {
    fixture.documents.set(settingsPath, { ...settings(), commitmentVersion: Number.MAX_SAFE_INTEGER });
    await expect(saveCommitment({ ...args(), settings: latestSettings() })).rejects.toThrow(/version limit/);
    for (const commitments of [null, {}, [record(), record()], [{ ...record(), grossMonthly: -1 }]]) {
      fixture.documents.set(settingsPath, { ...settings(), commitments });
      await expect(saveCommitment(args())).rejects.toThrow(/commitment/i);
    }
    expect(fixture.set).not.toHaveBeenCalled();
  });

  it.each(['duplicate', 'unsaved', 'invalid path'])('rejects %s source plan IDs', async mode => {
    const input = args();
    if (mode === 'duplicate') input.plans.push(input.plans[0]);
    else input.plans[0].id = mode === 'unsaved' ? 'new' : 'x/y';
    await expect(saveCommitment(input)).rejects.toThrow(/source plans/);
    expect(fixture.set).not.toHaveBeenCalled();
  });
});
