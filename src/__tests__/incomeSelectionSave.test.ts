import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveHouseholdInclusion, selectionVersion } from '@/lib/saveHouseholdInclusion';

const fixture = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), run: vi.fn() }));
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, ...path: string[]) => path.join('/'),
  runTransaction: (_db: unknown, callback: (tx: unknown) => unknown) => {
    fixture.run(); return callback({ get: fixture.get, set: fixture.set });
  } }));
const expected = { incomePlanIds: ['estimate'], housePlanId: 'home' };
const patch = { incomePlanIds: ['estimate', 'job'], incomePlanId: '', incomeReplacements: [
  { entityId: 'job', mode: 'portion' as const, replacesEntityId: 'estimate', annualAmount: 120000 }
] };
const args = () => ({ expected, patch, uid: 'alice', isCurrentScope: () => true, updateSettings: vi.fn() });
beforeEach(() => { vi.clearAllMocks(); fixture.get.mockResolvedValue({ data: () => ({ activePlans: expected }) }); });

describe('income inclusion persistence', () => {
  it('checks and writes selection plus the replacement array atomically, leaving other settings alone', async () => {
    const input = args(); await saveHouseholdInclusion(input);
    expect(fixture.get).toHaveBeenCalledWith('users/alice/settings/global');
    expect(fixture.set).toHaveBeenCalledWith('users/alice/settings/global', { activePlans: patch }, { merge: true });
    expect(fixture.set.mock.invocationCallOrder[0]).toBeGreaterThan(fixture.get.mock.invocationCallOrder[0]);
    expect(input.updateSettings).not.toHaveBeenCalled();
  });
  it('rejects concurrent selection edits instead of restoring stale mappings or overwriting another category', async () => {
    fixture.get.mockResolvedValue({ data: () => ({ activePlans: { ...expected, housePlanId: 'new-home' } }) });
    await expect(saveHouseholdInclusion(args())).rejects.toThrow(/selections changed/);
    expect(fixture.set).not.toHaveBeenCalled();
    fixture.get.mockResolvedValue({ data: () => ({ activePlans: { ...expected, incomeReplacements: [] } }) });
    await expect(saveHouseholdInclusion(args())).rejects.toThrow(/selections changed/);
  });
  it('checks scope before and after the transaction read', async () => {
    await expect(saveHouseholdInclusion({ ...args(), isCurrentScope: () => false })).rejects.toThrow(/profile changed/);
    expect(fixture.get).not.toHaveBeenCalled();
    await expect(saveHouseholdInclusion({ ...args(), isCurrentScope: vi.fn().mockReturnValueOnce(true).mockReturnValue(false) })).rejects.toThrow(/profile changed/);
    expect(fixture.set).not.toHaveBeenCalled();
  });
  it('uses scoped local settings when no account is present and writes nothing on read', async () => {
    expect(selectionVersion({ incomePlanId: '', incomePlanIds: [] })).toBe(selectionVersion({ incomePlanIds: [], incomePlanId: '' }));
    expect(fixture.run).not.toHaveBeenCalled();
    const input = { ...args(), uid: undefined };
    await saveHouseholdInclusion(input);
    expect(input.updateSettings).toHaveBeenCalledWith({ activePlans: { ...expected, ...patch } });
    expect(fixture.run).not.toHaveBeenCalled();
  });
});
