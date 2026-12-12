import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NextDollarRecommendations } from '@/components/NextDollarRecommendations';
import { DEMO_PLANS, DEMO_SETTINGS } from '@/lib/demoEngine';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { nextDollarContext } from '@/lib/nextDollarContext';

const write = vi.hoisted(() => vi.fn());
vi.mock('firebase/firestore', () => ({ setDoc: write, addDoc: write, deleteDoc: write, updateDoc: write,
  runTransaction: write, writeBatch: write }));
let facts: ReturnType<typeof nextDollarContext>;
beforeEach(() => {
  const data = renderHook(() => useMasterCalculations()).result.current.calculateMasterData(DEMO_PLANS, DEMO_SETTINGS)!;
  facts = nextDollarContext(data, DEMO_PLANS, DEMO_SETTINGS, '2026-12-12');
});
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const change = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const confirm = () => fireEvent.click(screen.getByLabelText(/checked take-home/));
const qualify = () => fireEvent.click(screen.getByLabelText(/confirm eligibility/));

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

it('compares and reorders independent priorities, then resets with no persistent changes', () => {
  const original = JSON.stringify(facts);
  const storage = vi.spyOn(Storage.prototype, 'setItem');
  render(<NextDollarRecommendations facts={{ ...facts, annualSurplus: 12000 }}/>);
  expect(screen.queryByText('Add a priority')).not.toBeInTheDocument();
  confirm();
  click('Cash buffer');
  change(/Requested amount/, '750');
  expect(screen.queryByText('Take-home cost')).not.toBeInTheDocument();
  qualify();
  click('Extra debt payment');
  const second = within(screen.getAllByRole('article')[1]);
  fireEvent.change(second.getByLabelText(/Outstanding debt/), { target: { value: '500' } });
  fireEvent.change(second.getByLabelText(/Requested amount/), { target: { value: '500' } });
  fireEvent.click(second.getByLabelText(/confirm eligibility/));
  expect(second.getByText(/250.00 remaining/)).toBeVisible();
  click('Move Extra debt payment up');
  expect(screen.getAllByRole('article')[0]).toHaveTextContent('1. Extra debt payment');
  expect(screen.getAllByRole('article')[0]).toHaveTextContent('$500.00/mo');
  click('Reset preview');
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByLabelText(/checked take-home/)).not.toBeChecked();
  expect(JSON.stringify(facts)).toBe(original);
  expect(write).not.toHaveBeenCalled();
  expect(storage).not.toHaveBeenCalled();
});

it('requires account confirmation and clears it on a destination change', () => {
  render(<NextDollarRecommendations facts={facts}/>);
  confirm();
  click('Portfolio deposit');
  change(/Destination account/, 'demo-rebalance');
  change(/Requested amount/, '500');
  qualify();
  expect(screen.getByText(/Portfolio preview/)).toBeVisible();
  expect(screen.getByText(/Cash \$500.00/)).toBeVisible();
  change(/Destination account/, '');
  expect(screen.queryByText(/Portfolio preview/)).not.toBeInTheDocument();
  expect(screen.getByLabelText(/confirm eligibility/)).not.toBeChecked();
});

it('shows the observed-pay bridge and withholds leverage until the user supplies the rate', () => {
  render(<NextDollarRecommendations facts={{ ...facts, manual: true, basis: undefined }}/>);
  confirm();
  click('Payroll contribution');
  change(/Payroll source/, 'demo-income');
  change(/Requested amount/, '500');
  change(/annual employee ceiling/, '100000');
  qualify();
  expect(screen.getByRole('status')).toHaveTextContent('Enter a marginal rate');
  change(/marginal rate/, '24');
  expect(screen.getByText('$380.00/mo')).toBeVisible();
  expect(screen.getByText('$120.00/mo')).toBeVisible();
  expect(screen.getByText('$500.00/mo')).toBeVisible();
  expect(screen.getByText('$0.00/mo')).toBeVisible();
});

it('explains missing facts without displaying the preview controls', () => {
  render(<NextDollarRecommendations facts={{ ...facts, blockers: ['Review payroll.'] }}/>);
  expect(screen.getByRole('status')).toHaveTextContent('Review payroll.');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});
