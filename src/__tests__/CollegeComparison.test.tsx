import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import CollegePlanner from '@/components/CollegePlanner';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import { calculateCollegeData } from '@/lib/calculations/college';
import type { BudgetPlan, CollegePlan, GlobalSettings, Plan } from '@/types/chart';

const fixture = vi.hoisted(() => ({
  plans: [] as Plan[], settings: null as GlobalSettings | null,
  signedIn: false, demo: false, savePlan: vi.fn(), openSavedPlan: vi.fn()
}));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: fixture.plans, isDemoMode: fixture.demo }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: fixture.settings }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: fixture.signedIn ? { uid: 'fixture' } : null }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ usePlanEditorNavigation: () => ({ openSavedPlan: fixture.openSavedPlan }) }));
vi.mock('@/hooks/usePlanManagement', () => ({ usePlanManagement: () => ({ savePlan: fixture.savePlan }) }));
vi.mock('@/components/PlanSelector', () => ({ PlanSelector: () => null }));
vi.mock('@/components/CollegeChart', () => ({
  CollegeChart: ({ chartData }: { chartData: { balance: number }[] }) => <output data-testid="enrollment-chart">{chartData.at(-1)!.balance}</output>
}));

const source: CollegePlan = {
  id: 'A', planName: 'A', planType: 'college', lastUpdated: new Date('2026-01-15'),
  details: {
    calculationMode: 'goal', childAge: 8, collegeAge: 18, currentBalance: 0,
    returnRate: 0, monthlyContribution: 100, targetAmount: 60000, targetDollarBasis: 'enrollment', useGlobalSettings: true
  }
};

function click(label: string) { fireEvent.click(screen.getByRole('button', { name: label })); }
function input(label: string, value: string) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
function row(label: string) { return within(screen.getByRole('rowheader', { name: label }).closest('tr')!); }

beforeEach(() => {
  fixture.plans = [source];
  fixture.settings = { returnRate: 0 } as GlobalSettings;
  fixture.signedIn = false;
  fixture.demo = false;
  fixture.savePlan.mockReset();
  fixture.openSavedPlan.mockReset();
});

describe('College comparison', () => {
  it('pairs monthly cost with the enrollment change, gap and a fixed starting point', () => {
    render(<CollegePlanner planId="A" />);
    click('Try a change');
    const panel = screen.getByRole('region', { name: 'College comparison' });
    expect(panel).toHaveFocus();
    expect(panel).toHaveTextContent('No change at enrollment');
    input('Monthly deposit ($)', '500');
    expect(panel).toHaveTextContent('$400 more each month');
    expect(panel).toHaveTextContent('$48,000 more at enrollment');
    expect(panel).toHaveTextContent('$60,000 · Goal met');
    expect(panel).toHaveTextContent('$100/mo → $12,000');
    input('Monthly deposit ($)', '0');
    expect(panel).toHaveTextContent('$60,000 still needed');
    expect(panel).toHaveTextContent('$100 less each month');
    input('Adjust monthly deposit', '800');
    expect(panel).toHaveTextContent('$36,000 above goal');
    input('Monthly deposit ($)', '');
    expect(panel).toHaveTextContent(/nonnegative/);
    expect(panel).not.toHaveTextContent('NaN');
    click('Reset');
    expect(panel).toHaveTextContent('No change each month');
    expect(fixture.savePlan).not.toHaveBeenCalled();
  });

  it('freezes the baseline, preserves a cancelled exit, restores exact inputs, and never writes on exit', () => {
    const mounted = render(<CollegePlanner planId="A" />);
    click('Try a change');
    input('Monthly deposit ($)', '500');
    expect(row('Monthly deposit').getByText('+$400')).toBeVisible();
    expect(row('Balance at enrollment').getByText('+$48,000')).toBeVisible();
    expect(screen.getByTestId('enrollment-chart')).toHaveTextContent('60000');
    fixture.settings = { returnRate: .08 } as GlobalSettings;
    mounted.rerender(<CollegePlanner planId="A" />);
    expect(screen.getByText(/source plan, date or linked assumptions changed/i)).toBeVisible();
    expect(screen.getByLabelText('Annual effective return (%)')).toHaveValue(0);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    click('Exit comparison');
    expect(row('Balance at enrollment').getByText('$60,000')).toBeVisible();
    click('Reset');
    expect(screen.getByLabelText('Monthly deposit ($)')).toHaveValue(100);
    expect(screen.getByTestId('enrollment-chart')).toHaveTextContent('12000');
    click('Exit comparison');
    expect(screen.queryByRole('table')).toBeNull();
    expect(fixture.savePlan).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
  it('explicitly restarts with changed assumptions and leaves a separate source untouched', () => {
    const mounted = render(<CollegePlanner planId="A" />);
    click('Try a change');
    fixture.plans = [...fixture.plans, { ...source, id: 'B', planName: 'B' }];
    mounted.rerender(<CollegePlanner planId="A" />);
    expect(screen.queryByText(/source plan, date or linked assumptions changed/i)).toBeNull();
    fixture.settings = { returnRate: .07 } as GlobalSettings;
    mounted.rerender(<CollegePlanner planId="A" />);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    click('Restart with latest inputs');
    expect(screen.getByLabelText('Annual effective return (%)')).toHaveValue(7);
    expect(screen.queryByText(/source plan, date or linked assumptions changed/i)).toBeNull();
    expect(fixture.savePlan).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
  it('solves the reverse question without populating planned deposits, and writes only on explicit separate save', async () => {
    fixture.signedIn = true;
    fixture.savePlan.mockImplementation(async record => ({ ...record, id: 'B' }));
    render(<CollegePlanner planId="A" />);
    click('Find required deposit');
    click('Try a change');
    input('Enrollment savings target ($)', '60120');
    expect(row('Required monthly deposit').getByText('+$1')).toBeVisible();
    expect(screen.getByLabelText('Already planned monthly deposit ($)')).toHaveValue(100);
    expect(screen.queryByRole('button', { name: 'Update plan' })).toBeNull();
    expect(fixture.savePlan).not.toHaveBeenCalled();
    click('Save as separate scenario');
    await waitFor(() => expect(fixture.openSavedPlan).toHaveBeenCalledTimes(1));
    const record = fixture.savePlan.mock.calls[0][0];
    expect(record).toMatchObject({ id: 'new', membership: 'variant', sourcePlanId: 'A',
      details: { monthlyContribution: 100, targetAmount: 60120, useGlobalSettings: false, linkedPortfolioIds: [] } });
    expect(source.details.targetAmount).toBe(60000);
    expect(record.details.projectionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('keeps a normal failed save editable and allows retry', async () => {
    fixture.signedIn = true;
    fixture.savePlan.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ ...source, id: 'B' });
    render(<CollegePlanner planId={null} />);
    input('Plan name', 'B');
    input('Monthly deposit ($)', '300');
    click('Save plan');
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    expect(screen.getByLabelText('Monthly deposit ($)')).toHaveValue(300);
    click('Save plan');
    await waitFor(() => expect(fixture.openSavedPlan).toHaveBeenCalledTimes(1));
    expect(fixture.savePlan.mock.calls[1][0]).toMatchObject({ id: 'new', planName: 'B', details: { monthlyContribution: 300 } });
  });
  it('offers local comparison to a signed-in demo user without a save control', () => {
    fixture.signedIn = true;
    fixture.demo = true;
    render(<CollegePlanner planId="A" />);
    click('Try a change');
    expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
    expect(fixture.savePlan).not.toHaveBeenCalled();
  });
});

it('keeps one $100 Budget commitment and a $400 College gap throughout a local experiment', () => {
  const budget: BudgetPlan = { id: 'budget', planType: 'budget', planName: 'Family budget',
    lastUpdated: new Date('2026-01-15'), details: { monthlyTakeHome: 3000, useGlobalSettings: false,
      lineItems: [{ id: 'deposit', bill: '529 deposit', monthlyAmount: 100, category: 'Education', payorId: 'Joint', company: '', notes: '' }] } };
  const college = { ...source, details: { ...source.details, calculationMode: 'contribution' as const } };
  fixture.plans = [college, budget];
  const settings = { returnRate: 0, activePlans: { collegePlanIds: [source.id], budgetPlanId: budget.id } } as GlobalSettings;
  fixture.settings = settings;
  const budgetHook = renderHook(() => useBudgetCalculations());
  const readBudget = () => budgetHook.result.current.calculateBudgetData(budget, settings, fixture.plans);
  expect(readBudget().waterfall).toMatchObject({ annualCoreBudget: 1200, netCashFlow: 34800 });
  render(<CollegePlanner planId={college.id} />);
  click('Try a change');
  expect(row('Required monthly deposit').getAllByText('$500')).toHaveLength(2);
  expect(row('Monthly funding gap').getAllByText('$400')).toHaveLength(2);
  input('Already planned monthly deposit ($)', '500');
  expect(row('Monthly funding gap').getByText('−$400')).toBeVisible();
  expect(readBudget().waterfall).toMatchObject({ annualCoreBudget: 1200, netCashFlow: 34800 });
  click('Reset');
  expect(row('Monthly funding gap').getAllByText('$400')).toHaveLength(2);
  expect(readBudget().injectedLineItems).toEqual([]);
  expect(calculateCollegeData(college, settings, fixture.plans).monthlyGap).toBe(400);
  expect(fixture.savePlan).not.toHaveBeenCalled();
});
