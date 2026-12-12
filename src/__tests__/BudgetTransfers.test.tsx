import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import BudgetPlanner from '@/components/BudgetPlanner';
import { useBudgetCalculations } from '@/hooks/useBudgetCalculations';
import { employeePayrollTransferId, resolveBudgetTransfers } from '@/lib/calculations/budgetTransfers';
import type { BudgetLineItem, BudgetPlan, GlobalSettings, HousePlan, IncomePlan, Plan, SavingsPlan } from '@/types/chart';

const fixture = vi.hoisted(() => ({ plans: [] as Plan[], save: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'synthetic' } }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: fixture.plans, isDemoMode: false }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: null }) }));
vi.mock('@/hooks/usePlanManagement', () => ({ usePlanManagement: () => ({ savePlan: fixture.save }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ usePlanEditorNavigation: () => ({ navigate: vi.fn(), openSavedPlan: vi.fn() }) }));
vi.mock('@/components/PlanSelector', () => ({ PlanSelector: () => null }));

const job: IncomePlan = { id: 'job', planType: 'income', planName: 'Paycheck A', membership: 'baseline', lastUpdated: new Date(0),
  details: { income: 120000, raiseRate: 0, saveRate: .1, taxRate: 0, returnRate: 0, balance: 0,
    timelineYears: 10, useGlobalSettings: false, payorId: 'A', employerMatchLimit: .1, employerMatchRate: 1 } };
const reference = employeePayrollTransferId(job);
const bill = (id = 'saving', monthlyAmount = 1000): BudgetLineItem => ({
  id, bill: 'Retirement', monthlyAmount, payorId: 'A', company: '', category: 'saving', payrollTransferId: reference,
});
const budget = (items: BudgetLineItem[], manual = false): BudgetPlan => ({
  id: 'budget', planType: 'budget', planName: 'Budget', membership: 'baseline', lastUpdated: new Date(0),
  details: { lineItems: items, useGlobalSettings: !manual, ...(manual ? { monthlyTakeHome: 7000 } : {}) },
});
const settings = { payors: ['A', 'B'], incomes: [], activePlans: {} } as GlobalSettings;
const calculate = (items: BudgetLineItem[], manual = false, sources: Plan[] = [job], view = 'All') =>
  renderHook(useBudgetCalculations).result.current.calculateBudgetData(budget(items, manual), settings, sources, view);

beforeEach(() => {
  fixture.plans = [job];
  fixture.save.mockReset().mockImplementation(async (plan: BudgetPlan) => ({ ...plan, id: 'saved' }));
});

describe('explicit Budget payroll attribution', () => {
  it('counts employee saving once in linked pay and never includes employer match in attribution', () => {
    const data = calculate([bill()]);
    expect(data.waterfall).toMatchObject({ takeHome: 108000, preTaxSavings: 12000, annualCoreBudget: 0, netCashFlow: 108000 });
    expect(data.attributedPayrollMonthly).toBe(1000);
    expect(data.totalExpenses).toBe(0);
    expect(data.floatMetrics.eligibleFloatMonthlySpend).toBe(0);
    expect(data.transfers.resolved).toBe(true);
  });

  it('attributes payroll with observed net pay without inferring or deducting modeled payroll', () => {
    const data = calculate([bill()], true);
    expect(data.waterfall).toMatchObject({ takeHome: 84000, grossIncome: 0, taxes: 0, preTaxSavings: 0, annualCoreBudget: 0, netCashFlow: 84000 });
    expect(data.attributedPayrollMonthly).toBe(1000);
    const changed = { ...job, details: { ...job.details, saveRate: .15, taxRate: .24 } };
    const stale = calculate([bill()], true, [changed]);
    expect(stale.waterfall.takeHome).toBe(84000);
    expect(stale.transfers.resolved).toBe(false);
    expect(stale.waterfall.annualCoreBudget).toBe(12000);
    expect(calculate([bill('saving', 1500)], true, [changed]).waterfall.netCashFlow).toBe(84000);
  });

  it('preserves independent equal transfers and distinct payroll sources', () => {
    const independent = { ...bill('independent'), payrollTransferId: undefined };
    const second = { ...job, id: 'second', planName: 'Paycheck B' };
    const data = calculate([bill(), independent, { ...bill('second'), payrollTransferId: employeePayrollTransferId(second) }], false, [job, second]);
    expect(data.waterfall).toMatchObject({ preTaxSavings: 24000, annualCoreBudget: 12000, netCashFlow: 204000 });
    expect(data.attributedPayrollMonthly).toBe(2000);
    expect(data.totalExpenses).toBe(1000);
  });

  it('keeps stable source identity through renaming and adopted plan revisions', () => {
    const revision = { ...job, id: 'revision', sourcePlanId: job.id, planName: 'Renamed paycheck' };
    expect(employeePayrollTransferId(revision)).toBe(reference);
    expect(calculate([bill()], false, [revision]).transfers.resolved).toBe(true);
    expect(calculate([bill()], false, [{ ...job, planName: 'Another name' }]).waterfall.annualCoreBudget).toBe(0);
  });

  it('attributes duplicated display references only once, regardless of row order', () => {
    const rows = [bill(), bill('copy')];
    for (const items of [rows, [...rows].reverse()]) {
      const data = calculate(items);
      expect(data.waterfall.annualCoreBudget).toBe(0);
      expect(data.attributedPayrollMonthly).toBe(1000);
      expect(data.issues.join(' ')).toMatch(/repeats a payroll reference/);
    }
  });

  it.each([
    ['missing', [], bill()],
    ['excluded variant', [{ ...job, membership: 'variant', sourcePlanId: job.id }], bill()],
    ['ambiguous identity', [job, { ...job, id: 'revision', sourcePlanId: job.id }], bill()],
    ['invalid source', [{ ...job, details: { ...job.details, balance: NaN } }], bill()],
    ['changed amount', [job], bill('saving', 1100)],
    ['wrong payor', [job], { ...bill(), payorId: 'B' }],
    ['ended contribution', [{ ...job, details: { ...job.details, timelineYears: 0 } }], bill()],
  ] as [string, Plan[], BudgetLineItem][] )('keeps the entered bill and flags a %s reference', (_name, sources, item) => {
    const data = calculate([item], true, sources);
    expect(data.transfers.resolved).toBe(false);
    expect(data.waterfall.annualCoreBudget).toBe(item.monthlyAmount * 12);
    expect(data.totalExpenses).toBe(item.monthlyAmount);
    expect(data.attributedPayrollMonthly).toBe(0);
    expect(data.issues.join(' ')).toMatch(/entered amount remains in bills/);
    expect(data.floatMetrics.eligibleFloatMonthlySpend).toBe(0);
  });

  it('treats an explicit zero contribution as zero and rejects nonfinite local amounts', () => {
    const zero = { ...job, details: { ...job.details, saveRate: 0 } };
    expect(calculate([bill('zero', 0)], false, [zero]).transfers.resolved).toBe(true);
    expect(calculate([bill('invalid', NaN)]).transfers.resolved).toBe(false);
    expect(calculate([bill('negative', -10)]).transfers.resolved).toBe(false);
    expect(resolveBudgetTransfers([bill()], [job], []).resolved).toBe(false);
  });

  it('keeps estimate, home, person totals and card spending consistent without counting goal requirements', () => {
    const house: HousePlan = { id: 'home', planType: 'house', planName: 'Home', membership: 'baseline', lastUpdated: new Date(0),
      details: { status: 'owned', currentLoanBalance: 12000, interestRate: 0, remainingTermMonths: 12 } };
    const goal: SavingsPlan = { id: 'goal', planType: 'savings', planName: 'Goal', membership: 'baseline', lastUpdated: new Date(0),
      details: { goalType: 'target_amount', targetAmount: 999999, currentBalance: 0, timelineYears: 1, taxRate: 0, returnRate: 0 } };
    const rows = [bill(), { ...bill('monthly-estimate', 3000), payrollTransferId: undefined, payorId: 'Joint' },
      { ...bill('food', 500), bill: 'Food', payrollTransferId: undefined }];
    for (const view of ['All', 'A', 'B', 'Joint']) {
      const data = calculate(rows, true, [job, house, goal], view);
      expect(data.estimateRemainder).toBe(1500);
      expect(data.totalExpenses).toBe(data.waterfall.annualCoreBudget / 12);
      expect(data.totalExpenses).toBe(({ All: 3000, A: 1750, B: 1250, Joint: 2500 })[view]);
      expect(data.attributedPayrollMonthly).toBe(['All', 'A'].includes(view) ? 1000 : 0);
      expect(data.floatMetrics.eligibleFloatMonthlySpend).toBe(['All', 'A'].includes(view) ? 500 : 0);
    }
    const invalidEstimate = calculate([{ ...bill('monthly-estimate'), payorId: 'Joint' }]);
    expect(invalidEstimate.transfers.resolved).toBe(false);
    expect(invalidEstimate.totalExpenses).toBe(1000);
  });

  it('uses post-tax employee payroll exactly once', () => {
    const postTax = { ...job, details: { ...job.details, taxType: 'postTax' as const, taxRate: .24 } };
    expect(calculate([bill()], false, [postTax]).waterfall).toMatchObject({
      preTaxSavings: 0, postTaxSavings: 12000, takeHome: 79200, annualCoreBudget: 0, netCashFlow: 79200,
    });
  });
});

describe('Budget payroll reference editing', () => {
  it('links, edits, repairs, unlinks and saves a reference while retaining observed net pay', async () => {
    render(<BudgetPlanner initialBudget={budget([{ ...bill(), payrollTransferId: undefined }], true)} />);
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$6,000');
    fireEvent.change(screen.getByLabelText('Bill 1 payroll reference'), { target: { value: reference } });
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$7,000');
    expect(screen.getByText(/Attribution only/)).toBeVisible();
    expect(screen.getByText(/Observed take-home pay stays unchanged/)).toBeVisible();
    expect(screen.queryByText('Modeled payroll details')).toBeNull();
    fireEvent.change(screen.getByLabelText('Bill 1 monthly amount'), { target: { value: '1100' } });
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$5,900');
    expect(screen.getByText(/Provisional result/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Use current employee contribution' }));
    expect(screen.getByLabelText('Bill 1 monthly amount')).toHaveValue(1000);
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$7,000');
    fireEvent.change(screen.getByLabelText('Bill 1 payroll reference'), { target: { value: '' } });
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$6,000');
    fireEvent.change(screen.getByLabelText('Bill 1 payroll reference'), { target: { value: reference } });
    fireEvent.click(screen.getByLabelText('Use household income'));
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$9,000');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Budget' })); });
    expect(fixture.save).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({
      useGlobalSettings: true, monthlyTakeHome: 7000, lineItems: [expect.objectContaining({ payrollTransferId: reference, monthlyAmount: 1000 })],
    }) }));
  });

  it('reopens a broken reference with an explicit warning and lets the user keep it as a bill', () => {
    fixture.plans = [budget([bill()], true)];
    render(<BudgetPlanner planId="budget" />);
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$6,000');
    expect(screen.getByText(/Provisional result/)).toBeVisible();
    expect(within(screen.getByLabelText('Bill 1 payroll reference')).getByRole('option', { name: 'Unavailable payroll reference' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bill 1 payroll reference'), { target: { value: '' } });
    expect(screen.queryByText(/Provisional result/)).toBeNull();
    expect(screen.getByLabelText('Monthly balance')).toHaveTextContent('$6,000');
  });
});
