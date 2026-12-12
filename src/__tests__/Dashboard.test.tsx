import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Dashboard from '../app/page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

// Mock contexts
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/contexts/PlansContext', () => ({
  usePlans: vi.fn(),
}));

vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: vi.fn(),
}));

import { useAuth } from '@/contexts/AuthContext';
import { usePlans } from '@/contexts/PlansContext';
import { useSettings } from '@/contexts/SettingsContext';

describe('User Story: Dashboard displays saved plans', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows empty state when user has no plans', () => {
    (useAuth as any).mockReturnValue({ user: { uid: '123', email: 'test@example.com' }, loading: false });
    (usePlans as any).mockReturnValue({ plans: [], loading: false });
    (useSettings as any).mockReturnValue({ settings: { activePlans: {} }, loading: false });

    render(<Dashboard />);

    expect(screen.getByLabelText('Gross pay')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New College Plan' })).toHaveAttribute('href', '/college?plan=new');
    expect(screen.getByRole('link', { name: 'Optional Setup' })).toHaveAttribute('href', '/onboarding');
  });

  it('keeps the sample and changes local until the user asks to preview', () => {
    const setGuestStart = vi.fn();
    (useAuth as any).mockReturnValue({ user: null, loading: false });
    (usePlans as any).mockReturnValue({ plans: [], loading: false, setGuestStart });
    (useSettings as any).mockReturnValue({ settings: { activePlans: {} }, loading: false });
    render(<Dashboard />);
    const preview = screen.getByRole('button', { name: 'Preview my dashboard' });
    expect(preview).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Gross pay'), { target: { value: '72000' } });
    fireEvent.click(screen.getByRole('button', { name: /^monthly$/i }));
    expect(screen.getByLabelText('Gross pay')).toHaveValue(6000);
    fireEvent.click(screen.getByRole('button', { name: 'Emergency fund' }));
    expect(setGuestStart).not.toHaveBeenCalled();
    fireEvent.click(preview);
    expect(setGuestStart).toHaveBeenCalledWith(expect.objectContaining({
      frequency: 'monthly', income: '6000', targets: { reserve: '' }, spending: ''
    }));
  });

  it('displays all a users saved plans', () => {
    (useAuth as any).mockReturnValue({ user: { uid: '123', email: 'test@example.com' }, loading: false });
    (usePlans as any).mockReturnValue({
      plans: [
        { id: '1', planName: 'My Awesome Income Plan', planType: 'income', details: { income: 100000 } },
        { id: '2', planName: 'Retirement Savings', planType: 'savings', details: { desiredIncome: 80000 } },
        { id: '3', planName: 'Oak House', planType: 'house', details: { currentValue: 500000, currentLoanBalance: 400000 } },
        { id: '4', planName: 'Legacy Plan', planType: 'debt', details: {} }
      ],
      loading: false
    });
    (useSettings as any).mockReturnValue({ settings: { activePlans: {} }, loading: false });

    render(<Dashboard />);

    // Verify Income Plan shows up
    expect(screen.getByText('My Awesome Income Plan')).toBeInTheDocument();
    // Verify Savings Plan shows up
    expect(screen.getByText('Retirement Savings')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Oak House' })).toHaveAttribute('href', '/house?plan=3');
    expect(screen.getByText('Loan Balance')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Legacy Plan' })).not.toBeInTheDocument();
  });
});
