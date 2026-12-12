import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import DeploymentDashboard from '@/components/DeploymentDashboard';
import { DEMO_PLANS, DEMO_SETTINGS } from '@/lib/demoEngine';
import type { RebalancePlan } from '@/types/chart';

const mock = vi.hoisted(() => ({
  savePlan: vi.fn(), takeSnapshot: vi.fn(), updateSettings: vi.fn(), navigation: vi.fn()
}));
const original = DEMO_PLANS.find(p => p.planType === 'rebalance') as RebalancePlan;
let live = original;
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'test' } }) }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({ scope: { kind: 'account' }, isCurrentScope: () => true }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: DEMO_SETTINGS, updateSettings: mock.updateSettings }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ plans: [live], isDemoMode: false }) }));
vi.mock('@/hooks/usePlanEditorNavigation', () => ({ usePlanEditorNavigation: (dirty: boolean) => { mock.navigation(dirty); return {}; } }));
vi.mock('@/hooks/usePlanManagement', () => ({ usePlanManagement: () => mock }));
vi.mock('@/lib/firebase/firestore', () => ({ db: null }));
vi.mock('@/components/PlanSelector', () => ({ PlanSelector: () => null }));
vi.mock('@/components/HistoryTracker', () => ({ HistoryTracker: () => null }));
vi.mock('@/components/LiveOptionsScanner', () => ({ LiveOptionsScanner: () => null }));

afterEach(() => {
  live = original;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
const change = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (text: string) => fireEvent.click(screen.getByText(text));

it('freezes a local comparison, resets all experiments and returns to the unsaved draft with no writes', () => {
  const initial = JSON.stringify(original);
  const view = render(<DeploymentDashboard planId={original.id}/>);
  change(/Plan Name/i, 'Local edits');
  click('Compare a deposit');
  expect(screen.getByText('Local edits · Taxable')).toBeVisible();
  expect(screen.getByText('$0 invested · $500 held in cash')).toBeVisible();
  expect(mock.navigation).toHaveBeenLastCalledWith(true);
  expect(screen.queryByText('Update portfolio')).not.toBeInTheDocument();
  expect(screen.getByText(/targets \$125,050 after the deposit/)).toBeVisible();
  click('Test VIX');
  change(/VIX index level/, '35');
  expect(screen.getByText(/Tactical illustration · \$500 invested/)).toBeVisible();
  click('Test a drawdown');
  change(/One-time deposit/, '123.45');
  click('Hypothetical sale costs');
  change(/Hypothetical sale amount/, '100');
  live = { ...original, planName: 'Changed elsewhere', details: { ...original.details, monthlyContribution: 900 } };
  view.rerender(<DeploymentDashboard planId={original.id}/>);
  expect(screen.getByText(/Your \$2,000 monthly deposit/)).toBeVisible();
  expect(screen.getByText(/Tactical illustration · \$123.45 invested/)).toBeVisible();
  click('Reset comparison');
  expect(screen.getByLabelText(/One-time deposit/)).toHaveValue(500);
  expect(screen.getByLabelText(/Hypothetical sale amount/)).toHaveValue('');
  expect(screen.getByLabelText('Test VIX')).not.toBeChecked();
  expect(screen.getByLabelText('Test a drawdown')).not.toBeChecked();
  click('Exit comparison');
  expect(screen.getByLabelText(/Plan Name/i)).toHaveValue('Local edits');
  expect(JSON.stringify(original)).toBe(initial);
  expect(mock.savePlan).not.toHaveBeenCalled();
  expect(mock.takeSnapshot).not.toHaveBeenCalled();
  expect(mock.updateSettings).not.toHaveBeenCalled();
});

it('keeps edited comparisons open on cancellation and discards them on confirmation', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<DeploymentDashboard planId={original.id}/>);
  click('Compare a deposit');
  change(/One-time deposit/, '-15');
  expect(screen.getByRole('alert')).toHaveTextContent('nonnegative');
  click('Exit comparison');
  expect(screen.getByLabelText(/One-time deposit/)).toHaveValue(-15);
  click('Exit comparison');
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText(/Plan Name/i)).toHaveValue(original.planName);
  expect(mock.navigation).toHaveBeenLastCalledWith(false);
  expect(mock.savePlan).not.toHaveBeenCalled();
});
