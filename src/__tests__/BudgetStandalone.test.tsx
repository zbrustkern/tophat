import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import BudgetPlanner from '@/components/BudgetPlanner';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import type { BudgetLineItem, BudgetPlan, GlobalSettings, HousePlan, IncomePlan, Plan } from '@/types/chart';

const fixture = vi.hoisted(() => ({ plans: [] as Plan[], save: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: fixture.plans, isDemoMode: false }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: null }) }));
vi.mock('@/hooks/usePlanManagement', () => ({ usePlanManagement: () => ({ savePlan: fixture.save }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ usePlanEditorNavigation: () => ({ navigate: vi.fn(), openSavedPlan: vi.fn() }) }));
vi.mock('@/components/PlanSelector', () => ({ PlanSelector: () => null }));

const base: BudgetPlan = { id: 'new', planName: 'Quick budget', planType: 'budget', lastUpdated: new Date(0),
  details: { useGlobalSettings: false, lineItems: [], monthlyTakeHome: 5000 } };
const row = (bill: string, amount: number, payorId = 'Joint', id = bill): BudgetLineItem => ({
  id, bill, monthlyAmount: amount, payorId, company: '', category: '' });
const house: HousePlan = { id: 'home', planType: 'house', planName: 'House A', lastUpdated: new Date(0),
  details: { status: 'owned', currentLoanBalance: 12000, interestRate: 0, remainingTermMonths: 12 } };
const income: IncomePlan = { id: 'income', planType: 'income', planName: 'Job', lastUpdated: new Date(0),
  details: { income: 60000, raiseRate: 0, saveRate: 0, taxRate: 0, returnRate: 0, balance: 0, useGlobalSettings: false } };
const settings = { payors: ['A', 'B', 'Joint'], incomes: [] } as unknown as GlobalSettings;
beforeEach(() => { fixture.plans = []; fixture.save.mockClear(); });

describe('Standalone monthly Budget', () => {
  it('shows observed take-home, bills, and cents left without inventing payroll details', () => {
    render(<BudgetPlanner planId={null} />);
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('—');
    fireEvent.change(screen.getByLabelText(/monthly take-home pay after/i), { target: { value: '3000.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    fireEvent.change(screen.getByLabelText('Bill 1 name'), { target: { value: 'Internet' } });
    fireEvent.change(screen.getByLabelText('Bill 1 monthly amount'), { target: { value: '105.25' } });
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$2,895.25');
    expect(screen.getByText('Entered household take-home pay')).toBeVisible();
    expect(screen.queryByText('Estimated taxes')).toBeNull();
    expect(fixture.save).not.toHaveBeenCalled();
  });
  it('uses a supplied initial draft only on New and replaces an estimate as bills are itemized', () => {
    const draft = { ...base, details: { ...base.details, lineItems: [row('Total spending estimate', 1000, 'Joint', 'monthly-estimate')] } };
    fixture.plans = [{ ...base, id: 'saved', planName: 'Saved one' }];
    const view = render(<BudgetPlanner planId={null} initialBudget={draft} />);
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$4,000');
    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    fireEvent.change(screen.getByLabelText('Bill 2 monthly amount'), { target: { value: '200' } });
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$4,000');
    expect(screen.getByText(/Remaining estimate \$800/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Total spending estimate' }));
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$4,800');
    view.unmount();
    render(<BudgetPlanner planId="saved" initialBudget={draft} />);
    expect(screen.getByLabelText('Plan Name')).toHaveValue('Saved one');
    expect(screen.queryByLabelText('Bill 1 name')).toBeNull();
  });
  it('splits shared expenses and housing across unique payors, partitions float, and flags duplicate rows', () => {
    const { result } = renderHook(useBudgetCalculations);
    const budget = { ...base, details: { ...base.details, includeHousing: true, lineItems: [
      row('Internet', 120), row('Coffee', 20, 'A', '1'), row('Coffee', 20, 'A', '2'), row('Joint legacy', 60, '')
    ] } };
    const project = (view: string) => result.current.calculateBudgetData(budget, { ...settings, payors: ['A', 'A', 'B', 'Joint'] }, [house], view);
    expect(project('All').waterfall.annualCoreBudget / 12).toBe(1220);
    expect(project('A').waterfall.annualCoreBudget / 12).toBe(630);
    expect(project('B').waterfall.annualCoreBudget / 12).toBe(590);
    expect(project('Joint').waterfall.annualCoreBudget / 12).toBe(1180);
    expect(project('A').floatMetrics.eligibleFloatMonthlySpend).toBe(130);
    expect(project('A').incomeKnown).toBe(false);
    expect(project('All').issues.join(' ')).toMatch(/Possible duplicate bill/);
  });
  it('distinguishes missing manual income from the older linked-income format', () => {
    const { result } = renderHook(useBudgetCalculations);
    const project = (budget: BudgetPlan) => result.current.calculateBudgetData(budget, settings, [income]);
    const legacy = { ...base, id: 'old', details: { useGlobalSettings: false, lineItems: [] } };
    expect(project(legacy).waterfall.takeHome).toBe(60000);
    expect(project({ ...legacy, id: 'new' }).incomeKnown).toBe(false);
    expect(project({ ...legacy, membership: 'standalone' }).incomeKnown).toBe(false);
    expect(project({ ...legacy, details: { ...legacy.details, monthlyTakeHome: 0 } }).waterfall.takeHome).toBe(0);
  });
});

it('flags possible payroll overlap without discarding a separate same-amount transfer', () => {
  const hook = renderHook(useBudgetCalculations).result.current;
  const retirement = { ...income, details: { ...income.details, saveRate: .12, payorId: 'A' } };
  const plan = { ...base, details: { useGlobalSettings: true, lineItems: [row('401(k) saving', 600, 'A')] } };
  const data = hook.calculateBudgetData(plan, settings, [retirement]);
  expect(data.issues.join(' ')).toMatch(/matches a modeled payroll contribution/);
  expect(data.waterfall.annualCoreBudget).toBe(7200);
  expect(data.waterfall.preTaxSavings).toBe(7200);
});

it('withholds an unavailable selected job instead of silently substituting baseline income', () => {
  const hook = renderHook(useBudgetCalculations).result.current;
  const plan = { ...base, details: { useGlobalSettings: true, lineItems: [] } };
  const data = hook.calculateBudgetData(plan, { ...settings, activePlans: { incomePlanIds: ['missing'] }, incomes: [{ payorId: 'A', amount: 50000 }] }, []);
  expect(data.incomeKnown).toBe(false);
  expect(data.waterfall.takeHome).toBe(0);
  expect(data.issues.join(' ')).toMatch(/unavailable/);
});
