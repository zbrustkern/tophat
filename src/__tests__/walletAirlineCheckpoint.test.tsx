import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WalletPage from '@/app/wallet/page';
import AirlineStatusPage from '@/app/airline-status/page';
import { SPEND_CATEGORIES } from '@/hooks/useWalletCalculations';

const database = vi.hoisted(() => ({
  profile: {} as Record<string, unknown>,
  getDoc: vi.fn(),
  setDoc: vi.fn(),
}));

vi.mock('@/contexts/FinanceScope', () => {
  const scope = { kind: 'account', key: 'account:fixture-user', uid: 'fixture-user' };
  const isCurrentScope = () => true;
  return { useFinanceScope: () => ({ scope, isCurrentScope }) };
});
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  getDoc: database.getDoc,
  setDoc: database.setDoc,
}));

beforeEach(() => {
  database.profile = {};
  database.getDoc.mockReset().mockImplementation(async () => {
    const profile = database.profile;
    return { data: () => profile };
  });
  database.setDoc.mockReset().mockImplementation(async (_path, changes) => {
    database.profile = { ...database.profile, ...changes };
  });
});
afterEach(cleanup);

async function save(name: string) {
  const button = screen.getByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByText('Saved.');
}

describe('Independent Wallet and Airline Status workflows', () => {
  it('describes monthly dollar inputs and preserves cents through a Wallet save', async () => {
    render(<WalletPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Wallet Profile' })).toBeEnabled());
    const travel = screen.getByLabelText(/^travel$/i);
    expect(travel).toHaveAttribute('inputmode', 'decimal');
    expect(travel).toHaveAccessibleDescription('US dollars per month.');
    fireEvent.change(travel, { target: { value: '1234.56' } });
    await save('Save Wallet Profile');
    expect(database.profile).toMatchObject({ spend: { travel: 1234.56 } });
    expect(travel).toHaveValue(1234.56);
    expect(screen.getByText('on $14,814.72 annual spend')).toBeVisible();
  });

  it('exposes the selected airline and spending units without changing target behavior', async () => {
    render(<AirlineStatusPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Airline Targets' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'United' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'American' }));
    expect(screen.getByRole('button', { name: 'American' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'United' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Target Tier')).toHaveValue('75000');
    expect(screen.getByLabelText('Expected LP from flying')).toHaveAccessibleDescription('Exclude card spend');
    expect(screen.getByLabelText(/^travel$/i)).toHaveAccessibleDescription('US dollars per month.');
  });

  it('keeps Airline manual spending independent and reopens six Wallet assignments and one custom-card fee', async () => {
    const airline = render(<AirlineStatusPage />);
    expect(screen.getByText(/estimate starts with no existing cards/i)).toBeVisible();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Airline Targets' })).toBeEnabled());
    fireEvent.change(screen.getByLabelText(/target tier/i), { target: { value: '4000' } });
    fireEvent.change(screen.getByLabelText(/^travel$/i), { target: { value: '150' } });

    expect(screen.getByText(/best modeled result is 3,880 PQP short/i)).toBeVisible();
    expect(screen.queryByText('Required Spend Shifts')).not.toBeInTheDocument();
    expect(screen.getByText('120 PQP')).toBeVisible();
    await save('Save Airline Targets');
    expect(database.profile).toMatchObject({
      targetAirline: 'united',
      targetTierReq: 4000,
      airlineSpendSource: 'manual',
      airlineManualSpend: { travel: 150 },
    });
    expect(database.profile).not.toHaveProperty('spend');
    expect(database.profile).not.toHaveProperty('currentWalletIds');
    airline.unmount();

    const wallet = render(<WalletPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Wallet Profile' })).toBeEnabled());
    fireEvent.click(screen.getByText('Add a custom card'));
    fireEvent.change(screen.getByLabelText('Custom card name'), { target: { value: 'One Fee Card' } });
    fireEvent.change(screen.getByLabelText('Annual fee ($)'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Card' }));
    const cardId = (screen.getAllByRole('option', { name: 'One Fee Card' })[0] as HTMLOptionElement).value;
    for (const category of SPEND_CATEGORIES) {
      fireEvent.change(screen.getByLabelText(new RegExp('^' + category + '$', 'i')), { target: { value: '100' } });
      fireEvent.change(screen.getByLabelText(new RegExp('^' + category + ' card$', 'i')), { target: { value: cardId } });
    }
    fireEvent.change(screen.getByLabelText('Airline Miles'), { target: { value: '1.5' } });
    expect(screen.getByText('Total Annual Fees').parentElement).toHaveTextContent('$99');
    await save('Save Wallet Profile');

    expect(database.profile).toMatchObject({
      currentWalletIds: Object.fromEntries(SPEND_CATEGORIES.map(category => [category, cardId])),
      customCards: [{ id: cardId, annualFee: 99, name: 'One Fee Card' }],
      valuations: { mileValue: 0.015 },
      airlineSpendSource: 'manual',
      airlineManualSpend: { travel: 150 },
    });
    const [savedPath, savedWallet, saveOptions] = database.setDoc.mock.calls[1];
    expect(savedPath).toBe('wallets/fixture-user');
    expect(savedWallet).not.toHaveProperty('targetTierReq');
    expect(savedWallet).not.toHaveProperty('airlineSpendSource');
    expect(saveOptions).toEqual({ merge: true });
    wallet.unmount();

    const reopenedWallet = render(<WalletPage />);
    await waitFor(() => expect(screen.getByLabelText(/^travel card$/i)).toHaveValue(cardId));
    expect(screen.getAllByRole('option', { name: 'One Fee Card' })).toHaveLength(6);
    expect(screen.getByText('Total Annual Fees').parentElement).toHaveTextContent('$99');
    expect(screen.getByLabelText('Airline Miles')).toHaveValue(1.5);
    reopenedWallet.unmount();

    render(<AirlineStatusPage />);
    await waitFor(() => expect(screen.getByLabelText('Spend source')).toHaveValue('manual'));
    expect(screen.getByLabelText(/^travel$/i)).toHaveValue(150);
    expect(screen.getByLabelText('Target Tier')).toHaveValue('4000');
    fireEvent.change(screen.getByLabelText('Spend source'), { target: { value: 'wallet' } });
    expect(screen.getByText('Current Annual Rewards').parentElement).toHaveTextContent('$72');
    await save('Save Airline Targets');
    expect(database.profile).toMatchObject({
      airlineSpendSource: 'wallet',
      airlineManualSpend: { travel: 150 },
      currentWalletIds: Object.fromEntries(SPEND_CATEGORIES.map(category => [category, cardId])),
    });
  });
});
