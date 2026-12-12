import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsPage from '@/app/settings/page';
import { DemoModeProvider, useDemoMode } from '@/contexts/DemoModeContext';
import { PlansProvider } from '@/contexts/PlansContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import type { GlobalSettings } from '@/types/chart';

const fixture = vi.hoisted(() => ({
  uid: 'account-a' as string | null,
  listeners: new Map<string, (snapshot: unknown) => void>(),
  write: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => {
  const isCurrentUser = (uid: string | null) => fixture.uid === uid;
  return {
    useAuth: () => ({ user: fixture.uid ? { uid: fixture.uid } : null, loading: false, isCurrentUser }),
  };
});
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_database: unknown, ...parts: string[]) => parts.join('/'),
  doc: (_database: unknown, ...parts: string[]) => parts.join('/'),
  onSnapshot: (path: string, receive: (snapshot: unknown) => void) => {
    fixture.listeners.set(path, receive);
    return () => fixture.listeners.delete(path);
  },
  setDoc: fixture.write,
}));

function SettingsWithoutFinanceContent() {
  return <DemoModeProvider><SettingsProvider><PlansProvider><DemoControl /><SettingsPage /></PlansProvider></SettingsProvider></DemoModeProvider>;
}

function DemoControl() {
  const { toggleDemoMode } = useDemoMode();
  return <button onClick={() => toggleDemoMode()}>Switch demo profile</button>;
}

function snapshot(uid: string, settings: Partial<GlobalSettings>) {
  act(() => fixture.listeners.get(`users/${uid}/settings/global`)!({ data: () => settings }));
}

const ageField = () => screen.getByRole('spinbutton', { name: /^Current Age$/i });
const saveButton = () => screen.getByRole('button', { name: /^Save Settings$/i });
const switchDemo = () => fireEvent.click(screen.getByRole('button', { name: 'Switch demo profile' }));
const editAge = (age: number) => fireEvent.change(ageField(), { target: { value: String(age) } });

beforeEach(() => {
  localStorage.clear();
  fixture.uid = 'account-a';
  fixture.listeners.clear();
  fixture.write.mockReset().mockResolvedValue(undefined);
});

describe('Settings page scope without the provider layout key', () => {
  it('clears a removed source claim without dropping another job or reviving it on reselect', async () => {
    render(<SettingsWithoutFinanceContent />);
    const gig = { entityId: 'gig', mode: 'additional' as const };
    snapshot('account-a', { activePlans: { incomePlanIds: ['estimate', 'job', 'gig'], incomeReplacements: [
      { entityId: 'job', mode: 'portion', replacesEntityId: 'estimate', annualAmount: 120000 }, gig
    ] } });
    await act(async () => fixture.listeners.get('users/account-a/plans')!({ docs: ['estimate', 'job', 'gig'].map(id => ({
      id, data: () => ({ planType: 'income', planName: 'Source ' + id,
        details: { householdEstimate: id === 'estimate', income: 200000, balance: 0 } })
    })) }));
    const box = screen.getByRole('checkbox', { name: 'Source job' });
    expect(box).toBeChecked();
    fireEvent.click(box);
    fireEvent.click(box);
    expect(screen.getByRole('checkbox', { name: 'Source estimate' })).toBeChecked();
    fireEvent.click(saveButton());
    await waitFor(() => expect(fixture.write).toHaveBeenCalledWith('users/account-a/settings/global', {
      activePlans: { incomePlanIds: ['estimate', 'gig', 'job'], incomePlanId: '', incomeReplacements: [gig] }
    }, { merge: true }));
  });

  it('preserves drafts during listener refreshes, saves just the edits and keeps changes typed during a write', async () => {
    render(<SettingsWithoutFinanceContent />);
    snapshot('account-a', { currentAge: 43, retirementAge: 65 });
    editAge(47);
    snapshot('account-a', { currentAge: 44, retirementAge: 69 });
    expect(ageField()).toHaveValue(47);
    expect(screen.getByRole('spinbutton', { name: 'Target Retirement Age' })).toHaveValue(69);

    let finish!: () => void;
    fixture.write.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    fireEvent.click(saveButton());
    expect(fixture.write).toHaveBeenCalledWith('users/account-a/settings/global', { currentAge: 47 }, { merge: true });
    expect(screen.queryByText('Settings saved.')).not.toBeInTheDocument();
    editAge(48);
    await act(async () => finish());
    expect(ageField()).toHaveValue(48);
    expect(screen.getByRole('status')).toHaveTextContent('Newer edits are still unsaved.');
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Settings saved.'));
    expect(fixture.write).toHaveBeenLastCalledWith('users/account-a/settings/global', { currentAge: 48 }, { merge: true });
    expect(saveButton()).toBeDisabled();
  });

  it('does not carry drafts across account, Demo and guest profiles', async () => {
    localStorage.setItem('tophat_local_settings:guest', JSON.stringify({ currentAge: 27 }));
    const view = render(<SettingsWithoutFinanceContent />);
    snapshot('account-a', { currentAge: 42 });
    editAge(78);

    switchDemo();
    expect(ageField()).toHaveValue(38);
    expect(ageField()).toBeDisabled();
    expect(saveButton()).toBeDisabled();
    expect(fixture.write).not.toHaveBeenCalled();
    fixture.uid = null;
    view.rerender(<SettingsWithoutFinanceContent />);
    switchDemo();
    expect(ageField()).toHaveValue(27);
    editAge(28);
    fireEvent.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(JSON.parse(localStorage.getItem('tophat_local_settings:guest')!)).toMatchObject({ currentAge: 28 });
    expect(fixture.write).not.toHaveBeenCalled();

    fixture.uid = 'account-b';
    view.rerender(<SettingsWithoutFinanceContent />);
    expect(screen.queryByRole('spinbutton', { name: /^Current Age$/i })).not.toBeInTheDocument();
    snapshot('account-b', { currentAge: 39 });
    expect(ageField()).toHaveValue(39);
    expect(saveButton()).toBeDisabled();
    expect(localStorage.getItem('tophat_local_settings:account:account-a')).toBeNull();
  });

  it('does not apply an old account save acknowledgement to a new account', async () => {
    const view = render(<SettingsWithoutFinanceContent />);
    snapshot('account-a', { currentAge: 45 });
    editAge(46);
    let acknowledge!: () => void;
    fixture.write.mockImplementationOnce(() => new Promise<void>(resolve => { acknowledge = resolve; }));
    fireEvent.click(saveButton());

    fixture.uid = 'account-b';
    view.rerender(<SettingsWithoutFinanceContent />);
    snapshot('account-b', { currentAge: 62 });
    await act(async () => acknowledge());
    expect(ageField()).toHaveValue(62);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(fixture.write).toHaveBeenCalledTimes(1);
    expect(fixture.write).toHaveBeenCalledWith('users/account-a/settings/global', { currentAge: 46 }, { merge: true });
    expect(localStorage.getItem('tophat_local_settings:account:account-b')).toBeNull();
  });

  it('keeps rejected settings edits available for retry', async () => {
    render(<SettingsWithoutFinanceContent />);
    snapshot('account-a', { currentAge: 29 });
    fixture.write.mockRejectedValueOnce(new Error('Settings write denied.'));
    editAge(30);
    fireEvent.click(saveButton());
    expect(await screen.findByRole('status')).toHaveTextContent('Settings write denied.');
    expect(ageField()).toHaveValue(30);
    expect(saveButton()).toBeEnabled();
  });
});

it('saves only an explicitly edited, balanced household policy', async () => {
  render(<SettingsWithoutFinanceContent/>);
  snapshot('account-a', { currentAge: 42 });
  await act(async () => fixture.listeners.get('users/account-a/plans')!({ docs: [] }));
  fireEvent.click(screen.getByText('Household investment policy'));
  expect(fixture.write).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Equities (%)'), { target: { value: '60' } });
  fireEvent.click(saveButton());
  expect(fixture.write).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Bonds (%)'), { target: { value: '40' } });
  fireEvent.click(saveButton());
  await waitFor(() => expect(fixture.write).toHaveBeenCalledWith('users/account-a/settings/global', {
    householdPolicy: { weights: { equity: 60, bond: 40, crypto: 0 }, cashPercent: 0, band: 2, excluded: [], locations: [] }
  }, { merge: true }));
});
