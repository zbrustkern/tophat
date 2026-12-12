import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { GoalShares } from '@/components/GoalShares';
import { fundingSources } from '@/lib/goalFunding';
import { DEMO_PLANS } from '@/lib/demoEngine';
import type { RebalancePlan, SavingsPlan } from '@/types/chart';

const fixture = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), current: vi.fn() }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({
  scope: { kind: 'account', uid: 'abc' }, isCurrentScope: fixture.current
}) }));
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...parts: string[]) => parts.join('/'),
  runTransaction: (_db: unknown, fn: (tx: unknown) => unknown) => fn(fixture)
}));
const account = DEMO_PLANS.find(p => p.planType === 'rebalance') as RebalancePlan;
const goal = DEMO_PLANS.find(p => p.planType === 'savings') as SavingsPlan;
const sources = fundingSources([account], ['Home', 'Car'].map(id => ({
  ...goal, id, planName: id, details: { ...goal.details, linkedPortfolioIds: [account.id] }
})));
function edit(home = '60', car = '40') {
  fireEvent.change(screen.getByLabelText(/share for Home/), { target: { value: home } });
  fireEvent.change(screen.getByLabelText(/share for Car/), { target: { value: car } });
}
beforeEach(() => {
  vi.resetAllMocks();
  fixture.current.mockReturnValue(true);
  fixture.get.mockResolvedValue({ data: () => ({}) });
});

it('has no writes until a valid split is explicitly saved and preserves other accounts', async () => {
  const unrelated = { accountId: 'outside', goalId: 'Car', share: 1 };
  fixture.get.mockResolvedValue({ data: () => ({ goalShares: [unrelated] }) });
  render(<GoalShares sources={sources} disabled={false}/>);
  const save = screen.getByText('Save shares');
  edit('80', '80');
  expect(save).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent('160.00%');
  edit();
  expect(screen.getByText('$750,000.00')).toBeVisible();
  expect(fixture.get).not.toHaveBeenCalled();
  fireEvent.click(save);
  await waitFor(() => expect(fixture.set).toHaveBeenCalledWith('users/abc/settings/global', {
    goalShares: [unrelated, { accountId: account.id, goalId: 'Home', share: .6 }, { accountId: account.id, goalId: 'Car', share: .4 }]
  }, { merge: true }));
});

it('rejects stale shares and retains the entered split', async () => {
  fixture.get.mockResolvedValue({ data: () => ({ goalShares: [{ accountId: account.id, goalId: 'Home', share: .25 }] }) });
  render(<GoalShares sources={sources} disabled={false}/>);
  edit();
  fireEvent.click(screen.getByText('Save shares'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not confirm');
  expect(screen.getByLabelText(/share for Car/)).toHaveValue(40);
  expect(fixture.set).not.toHaveBeenCalled();
});

it('rejects scope changes during the read', async () => {
  fixture.current.mockReturnValueOnce(true).mockReturnValue(false);
  render(<GoalShares sources={sources} disabled={false}/>);
  edit();
  fireEvent.click(screen.getByText('Save shares'));
  await waitFor(() => expect(fixture.get).toHaveBeenCalledWith('users/abc/settings/global'));
  expect(fixture.current).toHaveBeenCalledTimes(4);
  expect(fixture.set).not.toHaveBeenCalled();
});

it('removes unlinked shares on save and asks for a new split after relinking', async () => {
  const goals = sources[0].claims.map(c => c.goal);
  const previous = goals.map((g, i) => ({ accountId: account.id, goalId: g.id, share: i ? .4 : .6 }));
  fixture.get.mockResolvedValue({ data: () => ({ goalShares: previous }) });
  render(<GoalShares sources={fundingSources([account], goals.slice(0, 1), previous)} disabled={false}/>);
  fireEvent.change(screen.getByLabelText(/share for Home/), { target: { value: '100' } });
  fireEvent.click(screen.getByText('Save shares'));
  await waitFor(() => expect(fixture.set).toHaveBeenCalledOnce());
  const saved = fixture.set.mock.calls[0][1].goalShares;
  expect(saved).toEqual([{ accountId: account.id, goalId: 'Home', share: 1 }]);
  expect(fundingSources([account], goals, saved)[0].error).toMatch(/Confirm/);
});

it('does not overwrite a newly added claim on the same account', async () => {
  const added = { accountId: account.id, goalId: 'Unseen', share: .1 };
  fixture.get.mockResolvedValue({ data: () => ({ goalShares: [added] }) });
  render(<GoalShares sources={sources} disabled={false}/>);
  edit();
  fireEvent.click(screen.getByText('Save shares'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not confirm');
  expect(fixture.set).not.toHaveBeenCalled();
});

it('checks the global share limit before writing', async () => {
  const others = Array.from({ length: 99 }, (_, i) => ({ accountId: 'other', goalId: String(i), share: .01 }));
  fixture.get.mockResolvedValue({ data: () => ({ goalShares: others }) });
  render(<GoalShares sources={sources} disabled={false}/>);
  edit();
  fireEvent.click(screen.getByText('Save shares'));
  expect(await screen.findByRole('alert')).toHaveTextContent('100 goal shares');
  expect(fixture.set).not.toHaveBeenCalled();
});
