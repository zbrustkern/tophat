import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CollegePage from '@/app/college/page';
import IncomePage from '@/app/income/page';
import SavingsPage from '@/app/savings/page';
import BudgetPage from '@/app/budget/page';
import HousePage from '@/app/house/page';
import PortfolioPage from '@/app/tactical-allocation/page';
import { PlanNavigationHistory } from '@/components/PlanNavigationHistory';
import { DEMO_PLANS } from '@/lib/demoEngine';
import type { Plan } from '@/types/chart';

const fixture = vi.hoisted(() => ({
  plans: [] as Plan[],
  loading: false,
  error: null as string | null,
  scopeKey: 'account:fixture',
  push: vi.fn(),
  replace: vi.fn(),
  save: vi.fn<(plan: Plan) => Promise<Plan>>(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push: fixture.push, replace: fixture.replace }),
}));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => fixture }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: null }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'fixture' } }) }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({ scope: { key: fixture.scopeKey, kind: fixture.scopeKey === 'demo' ? 'demo' : 'account' } }) }));
vi.mock('@/hooks/usePlanManagement', () => ({
  usePlanManagement: () => {
    const [error, setError] = useState<string | null>(null);
    return {
      error,
      loading: false,
      savePlan: async (plan: Plan) => {
        try {
          setError(null);
          return await fixture.save(plan);
        } catch (err) {
          setError(String(err));
          throw err;
        }
      },
    };
  },
}));
vi.mock('@/components/HistoryTracker', () => ({ HistoryTracker: () => null }));

const editors = [
  ['/college', 'college', CollegePage],
  ['/income', 'income', IncomePage],
  ['/savings', 'savings', SavingsPage],
  ['/budget', 'budget', BudgetPage],
  ['/house', 'house', HousePage],
  ['/tactical-allocation', 'rebalance', PortfolioPage],
] as const;

function planName() {
  return screen.getByRole('textbox', { name: /^plan name$/i });
}

function setAddress(address: string) {
  window.history.replaceState(null, '', address);
}

beforeEach(() => {
  fixture.plans = [...DEMO_PLANS];
  fixture.loading = false;
  fixture.error = null;
  fixture.scopeKey = 'account:fixture';
  fixture.push.mockReset();
  fixture.replace.mockReset();
  fixture.save.mockReset();
});

describe('planner route lifecycle', () => {
  it.each(editors)('opens A, starts a new draft, and saves B from %s', async (path, type, Page) => {
    const savedA = DEMO_PLANS.find(plan => plan.planType === type)!;
    const nameA = savedA.planName;
    setAddress(`${path}?plan=${savedA.id}&via=fixture`);
    const view = render(<Page />);
    expect(planName()).toHaveValue(nameA);

    fireEvent.click(screen.getByRole('button', { name: 'New Plan', exact: true }));
    expect(fixture.push).toHaveBeenLastCalledWith(`${path}?plan=new&via=fixture`);
    setAddress(`${path}?plan=new&via=fixture`);
    view.rerender(<Page />);
    expect(planName()).not.toHaveValue(nameA);
    expect(fixture.replace).not.toHaveBeenCalled();

    fixture.save.mockImplementation(async draft => {
      const saved = { ...draft, id: 'saved-b' };
      fixture.plans = [...fixture.plans, saved];
      return saved;
    });
    fireEvent.change(planName(), { target: { value: 'Fresh plan B' } });
    fireEvent.click(screen.getByRole('button', { name: /^(Save Plan|Save Budget|Save Portfolio)$/i }));
    await waitFor(() => expect(fixture.push).toHaveBeenLastCalledWith(`${path}?plan=saved-b&via=fixture`));
    expect(fixture.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'new', planName: 'Fresh plan B' }));
    expect(savedA.planName).toBe(nameA);

    setAddress(`${path}?plan=saved-b&via=fixture`);
    view.rerender(<Page />);
    expect(planName()).toHaveValue('Fresh plan B');
    setAddress(`${path}?plan=${savedA.id}&via=fixture`);
    view.rerender(<Page />);
    expect(planName()).toHaveValue(nameA);
  });

  it('distinguishes bare defaults, invalid IDs, and a failed read', () => {
    setAddress('/college?via=fixture');
    const view = render(<CollegePage />);
    expect(fixture.replace).toHaveBeenLastCalledWith('/college?via=fixture&plan=demo-college');
    setAddress('/college?plan=demo-house');
    view.rerender(<CollegePage />);
    expect(screen.getByRole('alert')).toHaveTextContent('different planner');
    setAddress('/college?plan=missing');
    view.rerender(<CollegePage />);
    expect(screen.getByRole('alert')).toHaveTextContent('could not be found');
    fixture.error = 'Server response unavailable';
    view.rerender(<CollegePage />);
    expect(screen.getByRole('alert')).toHaveTextContent('Server response unavailable');
    expect(screen.queryByRole('textbox', { name: /^plan name$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start a new plan' })).toHaveAttribute('href', '/college?plan=new');
    setAddress('/college?plan=new');
    view.rerender(<CollegePage />);
    expect(planName()).toBeInTheDocument();
  });

  it('preserves a House draft on list refresh and on failed save', async () => {
    const original = DEMO_PLANS.find(plan => plan.planType === 'house')!;
    setAddress('/house?plan=demo-house');
    const view = render(<HousePage />);
    fireEvent.change(planName(), { target: { value: 'My local edits' } });
    fixture.plans = [{ ...original, planName: 'New listener payload' }];
    view.rerender(<HousePage />);
    expect(planName()).toHaveValue('My local edits');
    fixture.save.mockRejectedValueOnce(new Error('Save denied'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Update Plan' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Save denied');
      expect(planName()).toHaveValue('My local edits');
      expect(screen.getByRole('button', { name: 'Update Plan' })).toBeEnabled();
    } finally {
      log.mockRestore();
    }
    fixture.scopeKey = 'demo';
    view.rerender(<HousePage />);
    expect(planName()).toHaveValue('New listener payload');
  });

  it('binds edits during a first save to the confirmed ID after the write', async () => {
    setAddress('/house?plan=new');
    render(<HousePage />);
    let completeWrite: ((plan: Plan) => void) | undefined;
    fixture.save.mockImplementationOnce(() => new Promise(resolve => { completeWrite = resolve; }));
    fireEvent.change(planName(), { target: { value: 'Name I submitted' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Plan' }));
    fireEvent.change(planName(), { target: { value: 'Name I kept editing' } });
    const original = fixture.save.mock.calls[0][0];
    await act(async () => completeWrite?.({ ...original, id: 'new-house-id' }));
    expect(planName()).toHaveValue('Name I kept editing');
    expect(fixture.push).not.toHaveBeenCalled();

    fixture.save.mockImplementationOnce(async plan => plan);
    fireEvent.click(screen.getByRole('button', { name: 'Update Plan' }));
    await waitFor(() => expect(fixture.push).toHaveBeenLastCalledWith('/house?plan=new-house-id'));
    expect(fixture.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'new-house-id', planName: 'Name I kept editing' }));
  });

  it('guards repeated New, sidebar exits and canceled Back', async () => {
    setAddress('/');
    render(<PlanNavigationHistory />);
    window.history.pushState(null, '', '/college?plan=new&via=fixture');
    const view = render(<><a href="/">My Plans</a><CollegePage /></>);
    fireEvent.change(planName(), { target: { value: 'Keep this draft' } });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'New Plan', exact: true }));
      expect(fixture.push).not.toHaveBeenCalled();
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(fireEvent.click(screen.getByRole('link', { name: 'My Plans' }))).toBe(false);
      expect(confirm).toHaveBeenCalledTimes(2);
      await act(async () => window.history.back());
      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(3));
      await waitFor(() => expect(window.location.search).toBe('?plan=new&via=fixture'));
      expect(planName()).toHaveValue('Keep this draft');

      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: 'New Plan', exact: true }));
      expect(fixture.push).toHaveBeenLastCalledWith('/college?plan=new&via=fixture&draftId=1');
      setAddress('/college?plan=new&via=fixture&draftId=1');
      view.rerender(<><a href="/">My Plans</a><CollegePage /></>);
      expect(planName()).not.toHaveValue('Keep this draft');
    } finally {
      confirm.mockRestore();
    }
  });
});

function measure(label: string) {
  return screen.getByRole('row', { name: new RegExp(label, 'i') });
}

describe('standalone retirement experiments', () => {
  it('compares 10% and 12%, resets, and explicitly saves a separate Income variant', async () => {
    const income = DEMO_PLANS.find(plan => plan.planType === 'income')!;
    fixture.plans = [{
      ...income,
      details: {
        ...income.details, income: 120000, saveRate: 0.1, balance: 0, taxRate: 0, raiseRate: 0,
        returnRate: 0, useGlobalSettings: false, autoEscalateSavings: false, withdrawalRate: 0.04,
        currentAge: 55, timelineYears: 10,
      },
    }];
    setAddress('/income?plan=demo-income');
    render(<IncomePage />);
    expect(screen.getByText(/Retirement at age 65 in 10 years/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try a change' }));
    expect(measure('Initial gross retirement income')).toHaveTextContent('$400');
    const savingsRate = screen.getByLabelText(/Annual Savings Rate/i);
    fireEvent.change(savingsRate, { target: { value: '12' } });
    expect(measure('Employee savings rate')).toHaveTextContent('10%12%+2 pp');
    expect(measure('Employee savings / month')).toHaveTextContent('$1,000$1,200+$200');
    expect(measure('Take-home pay')).toHaveTextContent('$9,000$8,800−$200');
    expect(measure('Retirement balance')).toHaveTextContent('$120,000$144,000+$24,000');
    expect(measure('Initial gross retirement income')).toHaveTextContent('$400$480+$80');
    expect(fixture.save).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reset', exact: true }));
    expect(savingsRate).toHaveValue(10);
    expect(measure('Initial gross retirement income')).toHaveTextContent('$400$400$0');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      fireEvent.change(savingsRate, { target: { value: '12' } });
      fireEvent.click(screen.getByRole('button', { name: 'Exit comparison' }));
      expect(savingsRate).toHaveValue(12);
    } finally {
      confirm.mockRestore();
    }
    fixture.save.mockImplementation(async plan => ({ ...plan, id: 'income-variant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as a variant' }));
    await waitFor(() => expect(fixture.push).toHaveBeenLastCalledWith('/income?plan=income-variant'));
    expect(fixture.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'new', sourcePlanId: 'demo-income', membership: 'variant', details: expect.objectContaining({ saveRate: 0.12 }) }));
    expect(fixture.plans[0].details).toMatchObject({ saveRate: 0.1 });
  });

  it('uses a legacy annual target, solves $400 to $402 per month, and shows the planned gap', () => {
    const savings = DEMO_PLANS.find(plan => plan.planType === 'savings')!;
    fixture.plans = [{
      ...savings,
      details: {
        ...savings.details, goalType: undefined!, desiredIncome: 4800, currentBalance: 0,
        currentAge: 55, retirementAge: 65, useGlobalSettings: false, withdrawalRate: 0.04,
        returnRate: 0, taxRate: 0, plannedMonthlySavings: 1000,
      },
    }];
    setAddress('/savings?plan=demo-savings');
    render(<SavingsPage />);
    const monthlyGoal = screen.getByLabelText(/Desired Monthly Income/);
    expect(monthlyGoal).toHaveValue(400);
    fireEvent.click(screen.getByRole('button', { name: 'Try a change' }));
    fireEvent.change(monthlyGoal, { target: { value: '402' } });
    expect(measure('After-tax income goal')).toHaveTextContent('$400$402+$2');
    expect(measure('Required balance')).toHaveTextContent('$120,000$120,600+$600');
    expect(measure('Required savings')).toHaveTextContent('$1,000$1,005+$5');
    expect(measure('Savings gap')).toHaveTextContent('$0$5+$5');
    fireEvent.change(screen.getByLabelText('Income target period'), { target: { value: 'year' } });
    expect(screen.getByLabelText(/Desired Annual Income/)).toHaveValue(4824);
    fireEvent.click(screen.getByRole('button', { name: 'Reset', exact: true }));
    expect(screen.getByLabelText(/Desired Annual Income/)).toHaveValue(4800);
    expect(fixture.save).not.toHaveBeenCalled();
  });

  it('reloads a 5% Income withdrawal assumption and produces zero without income or assets', () => {
    const income = DEMO_PLANS.find(plan => plan.planType === 'income')!;
    fixture.plans = [{
      ...income,
      details: { ...income.details, income: 0, balance: 0, useGlobalSettings: false, withdrawalRate: 0.05, timelineYears: 35 },
    }];
    setAddress('/income?plan=demo-income');
    render(<IncomePage />);
    expect(screen.getByLabelText(/Safe Withdrawal Rate/)).toHaveValue(5);
    expect(screen.getByText(/in 35 years/)).toBeInTheDocument();
    expect(screen.getAllByText('$0').length).toBeGreaterThan(0);
  });
});
