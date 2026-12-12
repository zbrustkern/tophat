import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import HousePlanner from '@/components/HousePlanner';

const save = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'fixture' } }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: [], isDemoMode: false }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: null }) }));
vi.mock('@/hooks/usePlanManagement', () => ({ usePlanManagement: () => ({ savePlan: save }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ usePlanEditorNavigation: () => ({ navigate: vi.fn(), openSavedPlan: vi.fn() }) }));
vi.mock('@/components/PlanSelector', () => ({ PlanSelector: () => null }));

it('offers keyboard-readable balances and marks an edited projection as out of date without saving', () => {
  render(<HousePlanner planId={null}/>);
  expect(screen.getByLabelText('State')).toHaveValue('IL');
  const edit = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  edit('Current Loan Balance ($)', '12000');
  edit('Interest Rate (%)', '0');
  edit('Remaining Term (Months)', '12');
  fireEvent.click(screen.getByRole('button', { name: 'Calculate' }));
  expect(screen.getByText('$1,000.00 per month in principal and interest')).toBeVisible();
  fireEvent.click(screen.getByText('Yearly balances in dollars'));
  const table = screen.getByRole('table', { name: 'Home value and mortgage balances, including the final month' });
  expect(within(table).getByRole('cell', { name: '$12,000.00' })).toBeVisible();
  const paidOff = within(table).getByRole('rowheader', { name: '12' }).closest('tr')!;
  expect(within(paidOff).getByRole('cell', { name: '$0.00' })).toBeVisible();
  edit('Current Loan Balance ($)', '24000');
  expect(screen.getByRole('status')).toHaveTextContent('Results reflect your last calculation.');
  expect(screen.getByText('$1,000.00 per month in principal and interest')).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});
