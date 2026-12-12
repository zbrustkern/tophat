import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import DashboardPage from '@/app/dashboard/page';
import { DEMO_PLANS, DEMO_SETTINGS } from '@/lib/demoEngine';
import type { GlobalSettings, Plan } from '@/types/chart';

const fixture = vi.hoisted(() => ({ plans: [] as Plan[], settings: {} as GlobalSettings }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: fixture.plans, isDemoMode: true }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: fixture.settings }) }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({ scope: { kind: 'demo', key: 'demo' } }) }));
vi.mock('@/components/HouseholdChanges', () => ({ HouseholdChanges: () => null }));
vi.mock('@/components/GoalShares', () => ({ GoalShares: () => null }));
vi.mock('@/components/QuickStart', () => ({ QuickStart: () => null }));
vi.mock('@/components/HouseholdIncomeChoices', () => ({ HouseholdIncomeChoices: () => null }));

beforeEach(() => {
  fixture.plans = structuredClone(DEMO_PLANS);
  fixture.settings = structuredClone(DEMO_SETTINGS);
});

it('keeps missing spending beside cash flow and routine context in a closed disclosure', () => {
  fixture.plans = fixture.plans.filter(p => p.planType !== 'budget');
  fixture.settings.activePlans = { ...fixture.settings.activePlans, budgetPlanId: '' };
  render(<DashboardPage/>);
  const details = screen.getByText('What’s counted?').closest('details')!;
  expect(details).not.toHaveAttribute('open');
  expect(within(details).getByText(/Goals are targets/)).toBeInTheDocument();
  const missing = screen.getByText('No budget selected. Regular bills may be missing.');
  expect(missing.closest('details')).toBeNull();
  const cash = screen.getByRole('heading', { name: 'Monthly cash flow' }).parentElement!.parentElement!;
  expect(cash).toContainElement(missing);
  expect(within(missing.parentElement!).getByRole('link')).toHaveAttribute('href', '/budget?plan=new&from=dashboard');
  expect(screen.getByRole('link', { name: 'Projected assets and equity' })).toHaveAttribute('href', '/tactical-allocation');
});

it('keeps invalid bill warnings visible and links to the affected budget', () => {
  fixture.plans = fixture.plans.map(p => p.planType === 'budget' ? {
    ...p, details: { ...p.details, lineItems: [
      ...p.details.lineItems,
      { id: 'invalid', bill: 'Unknown monthly bill', company: '', category: 'Other', payorId: 'Joint', monthlyAmount: -1 }
    ] }
  } : p);
  render(<DashboardPage/>);
  const warning = screen.getByText('Review the monthly amount for Unknown monthly bill.');
  expect(warning.closest('details')).toBeNull();
  expect(within(warning.parentElement!).getByRole('link', { name: 'Review budget inputs' })).toHaveAttribute('href', '/budget?plan=demo-budget');
});
