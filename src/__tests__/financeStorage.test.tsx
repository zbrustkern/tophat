import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoModeProvider, useDemoMode } from '@/contexts/DemoModeContext';
import { PlansProvider, usePlans } from '@/contexts/PlansContext';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { HistoryTracker } from '@/components/HistoryTracker';
import WalletPage from '@/app/wallet/page';
import AirlineStatusPage from '@/app/airline-status/page';
import { usePlanManagement } from '@/hooks/usePlanManagement';
import { useWalletProfile } from '@/hooks/useWalletProfile';

const firebase = vi.hoisted(() => ({
  uid: 'account-a' as string | null,
  listeners: new Map<string, (value: unknown) => Promise<void> | void>(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
  onSnapshot: vi.fn(),
  httpsCallable: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: firebase.uid ? { uid: firebase.uid } : null,
    loading: false,
  }),
}));
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', async importOriginal => ({
  ...await importOriginal<typeof import('firebase/firestore')>(),
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  doc: (ref: { path?: string }, ...path: string[]) => path.length
    ? { path: path.join('/'), id: path[path.length - 1] }
    : { path: ref.path + '/generated', id: 'generated' },
  query: (ref: unknown) => ref,
  orderBy: vi.fn(),
  getDoc: firebase.getDoc,
  getDocs: firebase.getDocs,
  setDoc: firebase.setDoc,
  deleteDoc: firebase.deleteDoc,
  onSnapshot: firebase.onSnapshot,
}));
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: firebase.httpsCallable,
}));

function Finances({ children }: { children: ReactNode }) {
  return (
    <DemoModeProvider>
      <SettingsProvider>
        <PlansProvider>{children}</PlansProvider>
      </SettingsProvider>
    </DemoModeProvider>
  );
}

function docData(data: object | undefined) {
  return { data: () => data };
}

function planSnapshot(...plans: (object & { id: string })[]) {
  return {
    docs: plans.map(({ id, ...data }) => ({ id, ...docData(data) })),
  };
}

function useFinances() {
  return {
    demo: useDemoMode(),
    plans: usePlans(),
    settings: useSettings(),
    mutations: usePlanManagement(),
  };
}

beforeEach(() => {
  localStorage.clear();
  firebase.uid = 'account-a';
  firebase.listeners.clear();
  vi.resetAllMocks();
  firebase.getDoc.mockResolvedValue(docData(undefined));
  firebase.getDocs.mockResolvedValue({ docs: [] });
  firebase.setDoc.mockResolvedValue(undefined);
  firebase.deleteDoc.mockResolvedValue(undefined);
  firebase.onSnapshot.mockImplementation((ref, callback) => {
    firebase.listeners.set(ref.path, callback);
    return () => firebase.listeners.delete(ref.path);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Finance storage scopes', () => {
  it('keeps a persisted demo isolated even when an account is signed in', async () => {
    localStorage.setItem('tophat_demo_mode', 'true');
    const { result } = renderHook(() => ({ ...useFinances(), wallet: useWalletProfile() }), { wrapper: Finances });
    render(<HistoryTracker planId="demo-rebalance" />, { wrapper: Finances });
    expect(result.current.plans.plans.map(plan => plan.id)).toContain('demo-college');
    expect(result.current.settings.settings?.payors).toContain('Alex');
    expect(result.current.wallet.isAccount).toBe(false);

    await act(async () => {
      const demoPlan = result.current.plans.plans[0];
      await expect(result.current.mutations.savePlan(demoPlan)).rejects.toThrow(/demo/i);
      await expect(result.current.mutations.deletePlan(demoPlan.id)).rejects.toThrow(/demo/i);
      await expect(result.current.mutations.takeSnapshot(demoPlan.id)).rejects.toThrow(/demo/i);
      await expect(result.current.settings.updateSettings({ currentAge: 60 })).rejects.toThrow(/demo/i);
      await result.current.wallet.saveProfile({ targetAirline: 'american' });
    });

    expect(firebase.onSnapshot).not.toHaveBeenCalled();
    expect(firebase.getDoc).not.toHaveBeenCalled();
    expect(firebase.getDocs).not.toHaveBeenCalled();
    expect(firebase.setDoc).not.toHaveBeenCalled();
    expect(firebase.deleteDoc).not.toHaveBeenCalled();
    expect(firebase.httpsCallable).not.toHaveBeenCalled();
    expect(localStorage.getItem('tophat_local_settings:account:account-a')).toBeNull();
  });

  it('reads inline, form data, and nested legacy details in priority order without a migration write', async () => {
    firebase.getDoc.mockResolvedValue(docData({ currentBalance: 30 }));
    const { result } = renderHook(usePlans, { wrapper: Finances });
    await act(async () => {
      await firebase.listeners.get('users/account-a/plans')!(planSnapshot(
        { id: 'inline', planType: 'college', details: { currentBalance: 10 }, formData: { currentBalance: 100 }, membership: 'variant', sourcePlanId: 'legacy' },
        { id: 'form', planType: 'college', details: {}, formData: { currentBalance: 20 } },
        { id: 'legacy', planType: 'college' },
      ));
    });

    expect(result.current.plans.map(plan => plan.details)).toEqual([
      { currentBalance: 10 }, { currentBalance: 20 }, { currentBalance: 30 },
    ]);
    expect(result.current.plans[0]).toMatchObject({ membership: 'variant', sourcePlanId: 'legacy' });
    expect(result.current.plans[1]).not.toHaveProperty('membership');
    expect(firebase.getDoc).toHaveBeenCalledTimes(1);
    expect(firebase.getDoc).toHaveBeenCalledWith(expect.objectContaining({ path: 'users/account-a/plans/legacy/details/main' }));
    expect(firebase.setDoc).not.toHaveBeenCalled();
  });

  it('ignores late snapshots and prevents stale callbacks from writing after switching into demo', async () => {
    let finishLegacyRead!: (value: ReturnType<typeof docData>) => void;
    firebase.getDoc.mockImplementation(() => new Promise(resolve => { finishLegacyRead = resolve; }));
    const { result } = renderHook(useFinances, { wrapper: Finances });
    const oldSettingsListener = firebase.listeners.get('users/account-a/settings/global')!;
    const lateSnapshot = firebase.listeners.get('users/account-a/plans')!(planSnapshot({ id: 'private', planType: 'college' }));
    const previousSave = result.current.settings.updateSettings;

    await act(async () => {
      result.current.demo.toggleDemoMode(true);
      await expect(previousSave({ currentAge: 70 })).rejects.toThrow(/profile changed/i);
    });
    await act(async () => {
      finishLegacyRead(docData({ currentBalance: 15000 }));
      await lateSnapshot;
      oldSettingsListener(docData({ currentAge: 71 }));
    });

    expect(result.current.plans.plans.some(plan => plan.id === 'private')).toBe(false);
    expect(result.current.settings.settings?.currentAge).toBe(38);
    expect(firebase.setDoc).not.toHaveBeenCalled();
    expect(firebase.listeners.size).toBe(0);
  });

  it('keeps guest and UID-specific settings separate and masks the prior account while loading', async () => {
    firebase.uid = null;
    localStorage.setItem('tophat_local_settings', JSON.stringify({ currentAge: 93 }));
    const { result, rerender } = renderHook(useFinances, { wrapper: Finances });
    expect(result.current.settings.settings?.currentAge).toBe(35);
    await act(async () => { await result.current.settings.updateSettings({ currentAge: 45 }); });
    expect(firebase.setDoc).not.toHaveBeenCalled();

    firebase.uid = 'account-a';
    rerender();
    expect(result.current.settings.settings).toBeNull();
    act(() => { firebase.listeners.get('users/account-a/settings/global')!(docData({ currentAge: 55 })); });
    await act(async () => { await result.current.settings.updateSettings({ currentAge: 56 }); });
    expect(firebase.setDoc).toHaveBeenCalledWith(expect.objectContaining({ path: 'users/account-a/settings/global' }), { currentAge: 56 }, { merge: true });
    expect(JSON.parse(localStorage.getItem('tophat_local_settings:account:account-a')!)).toMatchObject({ currentAge: 56 });
    expect(JSON.parse(localStorage.getItem('tophat_local_settings:guest')!)).toMatchObject({ currentAge: 45 });

    firebase.uid = 'account-b';
    rerender();
    expect(result.current.settings.settings).toBeNull();
    await act(async () => {
      firebase.listeners.get('users/account-b/settings/global')!(docData(undefined));
    });
    expect(result.current.settings.settings?.currentAge).toBe(35);
    expect(localStorage.getItem('tophat_local_settings:account:account-b')).toBeNull();
  });

  it('discards late legacy plan reads after changing accounts', async () => {
    let finishLegacyRead!: (value: ReturnType<typeof docData>) => void;
    firebase.getDoc.mockImplementation(() => new Promise(resolve => { finishLegacyRead = resolve; }));
    const { result, rerender } = renderHook(usePlans, { wrapper: Finances });
    const lateSnapshot = firebase.listeners.get('users/account-a/plans')!(planSnapshot({ id: 'old-account', planType: 'college' }));

    firebase.uid = 'account-b';
    rerender();
    expect(result.current.plans).toEqual([]);
    expect(result.current.loading).toBe(true);
    await act(async () => {
      await firebase.listeners.get('users/account-b/plans')!(planSnapshot({ id: 'new-account', planType: 'college', details: { currentBalance: 1000 } }));
      finishLegacyRead(docData({ currentBalance: 15000 }));
      await lateSnapshot;
    });

    expect(result.current.plans.map(plan => plan.id)).toEqual(['new-account']);
    expect(firebase.setDoc).not.toHaveBeenCalled();
  });

  it('publishes an acknowledged new plan and keeps the old record separate', async () => {
    const { result } = renderHook(useFinances, { wrapper: Finances });
    await act(async () => {
      await firebase.listeners.get('users/account-a/plans')!(planSnapshot({
        id: 'original', planType: 'college', planName: 'Original', details: { currentBalance: 2000 },
      }));
    });
    await act(async () => {
      const saved = await result.current.mutations.savePlan({ ...result.current.plans.plans[0], id: 'new', planName: 'New' });
      expect(saved).toMatchObject({ id: 'generated', membership: 'standalone' });
    });
    expect(firebase.setDoc).toHaveBeenCalledWith(expect.objectContaining({ path: 'users/account-a/plans/generated' }),
      expect.objectContaining({ planName: 'New', membership: 'standalone' }), { mergeFields: expect.arrayContaining(['details']) });
    expect(firebase.setDoc.mock.calls[0][1]).not.toHaveProperty('sourcePlanId');
    expect(result.current.plans.plans.map(plan => [plan.id, plan.planName])).toEqual([
      ['original', 'Original'], ['generated', 'New'],
    ]);
  });

  it('loads history once for a stable scope and refreshes only when requested', async () => {
    const { rerender } = render(<HistoryTracker planId="saved-portfolio" />, { wrapper: Finances });
    await screen.findByText(/save a snapshot or reconstruct an estimate/i);
    rerender(<HistoryTracker planId="saved-portfolio" />);
    expect(firebase.getDocs).toHaveBeenCalledTimes(1);
    rerender(<HistoryTracker planId="saved-portfolio" revision={1} />);
    await waitFor(() => expect(firebase.getDocs).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['Wallet Profile', WalletPage],
    ['Airline Targets', AirlineStatusPage],
  ] as const)('surfaces a failed %s save and keeps the edited input', async (label, Page) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    firebase.setDoc.mockRejectedValueOnce(new Error('Offline'));
    render(<Page />, { wrapper: Finances });
    const button = screen.getByRole('button', { name: 'Save ' + label });
    await waitFor(() => expect(button).not.toBeDisabled());
    const input = screen.getAllByRole('spinbutton')[0];
    fireEvent.change(input, { target: { value: '1234' } });
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save. Your edits are still on this page.');
    expect(input).toHaveValue(1234);
    expect(button).not.toBeDisabled();
  });
});
