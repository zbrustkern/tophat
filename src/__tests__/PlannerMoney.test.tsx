import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { QuickStart } from '@/components/QuickStart';
import IncomePlanner from '@/components/IncomePlanner';
import BudgetPlanner from '@/components/BudgetPlanner';
import SavingsPlanner from '@/components/SavingsPlanner';
import { DEMO_SETTINGS } from '@/lib/demoEngine';
import { buildStartingPlans, type StartingPoint } from '@/lib/startingPoint';
import type { Plan, SavingsPlan } from '@/types/chart';

const state = vi.hoisted(() => ({ guest: null as StartingPoint | null, plans: [] as Plan[], save: vi.fn(), guestSave: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'test' } }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: state.plans, guestStart: state.guest, setGuestStart: state.guestSave }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: DEMO_SETTINGS }) }));
vi.mock('@/hooks/usePlanManagement', () => ({ usePlanManagement: () => ({ savePlan: state.save }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ usePlanEditorNavigation: () => ({ navigate: vi.fn(), openSavedPlan: vi.fn() }) }));
vi.mock('@/components/PlanSelector', () => ({ PlanSelector: () => null }));
vi.mock('@/components/IncomeChart', () => ({ IncomeChart: () => null }));
vi.mock('@/components/SavingsChart', () => ({ SavingsChart: () => null }));
vi.mock('@/lib/firebase/clientApp', () => ({ db: null }));
const finance = { scope: { kind: 'guest' }, isCurrentScope: () => true } as any;
const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => { state.guest = null; state.plans = []; state.save.mockReset().mockImplementation(async p => ({ ...p, id: 'saved' })); state.guestSave.mockReset(); });

it.each([false, true])('Quick Start preserves exact source on toggles, blur, save and reload (edited=%s)', edited => {
  const view = render(<QuickStart settings={DEMO_SETTINGS} finance={finance} onDone={() => {}} />);
  change('Gross pay', '100000');
  for (let i = 0; i < 3; i++) {
    fireEvent.click(screen.getByRole('button', { name: 'monthly', exact: true }));
    expect(screen.getByLabelText('Gross pay')).toHaveValue(8333.33);
    fireEvent.focus(screen.getByLabelText('Gross pay'));
    fireEvent.blur(screen.getByLabelText('Gross pay'));
    fireEvent.click(screen.getByRole('button', { name: 'annual', exact: true }));
    expect(screen.getByLabelText('Gross pay')).toHaveValue(100000);
  }
  fireEvent.click(screen.getByRole('button', { name: 'monthly', exact: true }));
  if (edited) { change('Gross pay', '8333.3'); change('Gross pay', '8333.33'); }
  fireEvent.click(screen.getByRole('button', { name: /Preview my dashboard/i }));
  state.guest = state.guestSave.mock.calls[0][0];
  expect(buildStartingPlans(state.guest!, new Date()).pay.details.income).toBe(edited ? 99999.96 : 100000);
  view.unmount();
  render(<QuickStart settings={DEMO_SETTINGS} finance={finance} />);
  fireEvent.click(screen.getByRole('button', { name: 'annual', exact: true }));
  expect(screen.getByLabelText('Gross pay')).toHaveValue(edited ? 99999.96 : 100000);
});

it.each([false, true])('Savings preserves annual precision while monthly, saving and loading (edited=%s)', async edited => {
  const view = render(<SavingsPlanner planId={null} />);
  expect(screen.getByLabelText('Desired Monthly Income ($)')).toHaveValue(8333.33);
  for (let i = 0; i < 3; i++) {
    fireEvent.focus(screen.getByLabelText('Desired Monthly Income ($)'));
    fireEvent.blur(screen.getByLabelText('Desired Monthly Income ($)'));
    change('Income target period', 'year');
    expect(screen.getByLabelText('Desired Annual Income ($)')).toHaveValue(100000);
    change('Income target period', 'month');
  }
  if (edited) { change('Desired Monthly Income ($)', '8333.3'); change('Desired Monthly Income ($)', '8333.33'); }
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Plan' })); });
  const saved = state.save.mock.calls[0][0] as SavingsPlan;
  expect(saved.details.desiredIncome).toBe(edited ? 99999.96 : 100000);
  state.plans = [{ ...saved, id: 'saved' }];
  view.unmount();
  render(<SavingsPlanner planId="saved" />);
  expect(screen.getByLabelText('Desired Monthly Income ($)')).toHaveValue(8333.33);
  change('Income target period', 'year');
  expect(screen.getByLabelText('Desired Annual Income ($)')).toHaveValue(edited ? 99999.96 : 100000);
});

it('keeps Income edits and a live answer together above assumptions, including invalid and reset states', () => {
  render(<IncomePlanner planId={null} />);
  const region = screen.getByRole('region', { name: 'Edit and estimate' });
  const amount = within(region).getByLabelText('Annual Savings Rate (%)');
  const answer = within(region).getByLabelText('Current retirement estimate');
  const before = answer.textContent;
  change('Annual Savings Rate (%)', '25');
  expect(answer.textContent).not.toBe(before);
  expect(screen.getByText('Assumptions and plan details').closest('details')).not.toHaveAttribute('open');
  fireEvent.click(within(region).getByRole('button', { name: 'Try a change' }));
  change('Annual Savings Rate (%)', '30');
  expect(answer).toHaveTextContent('less in take-home pay per month');
  expect(answer).toHaveTextContent('more in retirement income per month');
  expect(answer).toHaveTextContent('Your starting point stays unchanged');
  fireEvent.click(within(region).getByRole('button', { name: 'Reset', exact: true }));
  expect(amount).toHaveValue(25);
  expect(answer).toHaveTextContent('No change');
  change('Annual Savings Rate (%)', '');
  expect(answer).toHaveTextContent('Unavailable');
  expect(within(region).queryByRole('button', { name: 'Save as a variant' })).not.toBeInTheDocument();
});

it('updates Savings immediately, withholds invalid results and resets the nearby comparison', () => {
  render(<SavingsPlanner planId={null} />);
  const region = screen.getByRole('region', { name: 'Edit and estimate' });
  const answer = within(region).getByLabelText('Current savings estimate');
  const before = answer.textContent;
  change('Desired Monthly Income ($)', '9000');
  expect(answer.textContent).not.toBe(before);
  fireEvent.click(within(region).getByRole('button', { name: 'Try a change' }));
  change('Desired Monthly Income ($)', '10000');
  expect(answer).toHaveTextContent('more in required savings per month');
  fireEvent.click(within(region).getByRole('button', { name: 'Reset', exact: true }));
  expect(within(region).getByLabelText('Desired Monthly Income ($)')).toHaveValue(9000);
  expect(answer).toHaveTextContent('No change');
  change('Desired Monthly Income ($)', '');
  expect(answer).toHaveTextContent('Unavailable');
  expect(within(region).queryByRole('button', { name: 'Save as a variant' })).not.toBeInTheDocument();
});

it('preserves sub-cent Income and Budget amounts on blur and save', async () => {
  const income = render(<IncomePlanner planId={null} />);
  change('Income in $/year', '1234567.123456');
  fireEvent.blur(screen.getByLabelText('Income in $/year'));
  expect(screen.getByLabelText('Income in $/year')).toHaveValue(1234567.12);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Plan' })); });
  expect(state.save.mock.calls[0][0].details.income).toBe(1234567.123456);
  income.unmount();
  render(<BudgetPlanner planId={null} />);
  change(/Monthly take-home pay after/, '10000.123456');
  fireEvent.blur(screen.getByLabelText(/Monthly take-home pay after/));
  fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(screen.getByLabelText('Bill 1 monthly amount')).toHaveValue(0);
  change('Bill 1 monthly amount', '10.123456');
  fireEvent.blur(screen.getByLabelText('Bill 1 monthly amount'));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Budget' })); });
  expect(state.save.mock.calls[1][0].details).toMatchObject({ monthlyTakeHome: 10000.123456, lineItems: [{ monthlyAmount: 10.123456 }] });
  change('Bill 1 monthly amount', '');
  expect(screen.getByLabelText('Bill 1 monthly amount')).toHaveValue(null);
  expect(screen.getByRole('button', { name: 'Save Budget' })).toBeDisabled();
  expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('—');
});
