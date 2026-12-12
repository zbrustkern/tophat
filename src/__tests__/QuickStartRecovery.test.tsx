import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { QuickStart } from '@/components/QuickStart';
import { PlansProvider, usePlans } from '@/contexts/PlansContext';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { DemoModeProvider } from '@/contexts/DemoModeContext';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { selectHousehold } from '@/lib/householdSelection';
import { guestKey } from '@/lib/startingPoint';

const state = vi.hoisted(() => ({ uid: 'a' as string | null, get: vi.fn(), set: vi.fn(),
  settingsListener: undefined as ((snapshot: object) => void) | undefined }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ loading: false, user: state.uid ? { uid: state.uid } : null }) }));
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', async original => ({
  ...await original<typeof import('firebase/firestore')>(),
  doc: (_db: unknown, ...path: string[]) => path.join('/'), collection: (_db: unknown, ...path: string[]) => path.join('/'),
  onSnapshot: (path: string, callback: (snap: object) => void) => {
    if (path.endsWith('/settings/global')) state.settingsListener = callback;
    callback(path.endsWith('/plans') ? { docs: [] } : { data: () => ({ activePlans: { incomePlanIds: [] } }) });
    return () => {};
  },
  runTransaction: async (_db: unknown, fn: (tx: { get: typeof state.get; set: typeof state.set }) => Promise<void>) =>
    fn({ get: state.get, set: state.set })
}));

function Fixture() {
  const finance = useFinanceScope();
  const { settings, loading } = useSettings();
  const { plans, loading: waiting, setGuestStart } = usePlans();
  if (!settings || loading || waiting) return null;
  if (plans.length) {
    const picked = selectHousehold(plans, settings.activePlans);
    return <><p>{picked.income[0]?.planName}</p><button onClick={() => setGuestStart(null)}>Clear preview</button></>;
  }
  return <QuickStart settings={settings} finance={finance} onDone={() => {}} />;
}
function mounted() {
  return render(<DemoModeProvider><SettingsProvider><PlansProvider><Fixture /></PlansProvider></SettingsProvider></DemoModeProvider>);
}
afterEach(() => { state.settingsListener = undefined; state.uid = 'a'; state.get.mockReset(); state.set.mockReset(); sessionStorage.clear(); localStorage.clear(); });

it('displays the new income on the signed-in household after previously clearing its selection', async () => {
  state.get.mockImplementation((path: string) => Promise.resolve({
    exists: () => path.endsWith('/settings/global'),
    data: () => path.endsWith('/settings/global') ? { activePlans: { incomePlanIds: [] } } : undefined
  }));
  state.set.mockImplementation((path: string, data: object) => {
    if (path.endsWith('/settings/global')) state.settingsListener?.({ data: () => data });
  });
  mounted();
  fireEvent.change(await screen.findByLabelText('Gross pay'), { target: { value: '96000' } });
  fireEvent.click(screen.getByRole('button', { name: /create my dashboard/i }));
  expect(await screen.findByText('Household income estimate')).toBeVisible();
  expect(state.set).toHaveBeenCalledWith('users/a/settings/global', {
    activePlans: { incomePlanIds: ['starter-income'] }
  }, { merge: true });
});

it('offers the existing plan after a transaction collision and keeps entered pay visible', async () => {
  state.get.mockImplementation((path: string) => Promise.resolve({
    exists: () => path.endsWith('/starter-income'), data: () => path.endsWith('/starter-income') ? { planType: 'income' } : undefined
  }));
  mounted();
  fireEvent.change(await screen.findByLabelText('Gross pay'), { target: { value: '96000' } });
  fireEvent.click(screen.getByRole('button', { name: /create my dashboard/i }));
  expect(await screen.findByRole('link', { name: 'Open existing plan' })).toHaveAttribute('href', '/income?plan=starter-income');
  expect(screen.getByRole('alert')).toHaveTextContent(/already exist/);
  expect(screen.getByLabelText('Gross pay')).toHaveValue(96000);
  expect(state.set).not.toHaveBeenCalled();
});

it('keeps network failures retryable instead of reporting a plan collision', async () => {
  state.get.mockRejectedValue(new Error('unavailable'));
  mounted();
  fireEvent.change(await screen.findByLabelText('Gross pay'), { target: { value: '96000' } });
  fireEvent.click(screen.getByRole('button', { name: /create my dashboard/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/check your connection/i);
  expect(screen.getByRole('button', { name: /create my dashboard/i })).toBeEnabled();
  expect(screen.queryByRole('link', { name: 'Open existing plan' })).toBeNull();
});

it('includes a restarted guest baseline in this tab, survives reload and clears without changing guest settings', async () => {
  state.uid = null;
  const previous = JSON.stringify({ activePlans: { incomePlanIds: [], budgetPlanId: '' } });
  localStorage.setItem('tophat_local_settings:guest', previous);
  const first = mounted();
  fireEvent.change(await screen.findByLabelText('Gross pay'), { target: { value: '72000' } });
  fireEvent.click(screen.getByRole('button', { name: /preview my dashboard/i }));
  expect(await screen.findByText('Household income estimate')).toBeVisible();
  expect(sessionStorage.getItem(guestKey)).toContain('72000');
  first.unmount();
  mounted();
  expect(await screen.findByText('Household income estimate')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Clear preview' }));
  await waitFor(() => expect(screen.getByLabelText('Gross pay')).toHaveValue(null));
  expect(sessionStorage.getItem(guestKey)).toBeNull();
  expect(localStorage.getItem('tophat_local_settings:guest')).toBe(previous);
  expect(state.get).not.toHaveBeenCalled();
  expect(state.set).not.toHaveBeenCalled();
});
