import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { HouseholdChanges } from '@/components/HouseholdChanges';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';
import { nextDollarContext } from '@/lib/nextDollarContext';
import { DEMO_PLANS, DEMO_SETTINGS } from '@/lib/demoEngine';
import type { HouseholdCommitment } from '@/types/chart';

const mock = vi.hoisted(() => ({ save: vi.fn(), kind: 'account', current: true }));
vi.mock('@/lib/saveCommitment', () => ({ saveCommitment: mock.save }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({
  scope: { kind: mock.kind, key: mock.kind === 'account' ? 'account:test' : mock.kind, uid: 'test' },
  isCurrentScope: () => mock.current
}) }));
beforeEach(() => {
  mock.kind = 'account';
  mock.current = true;
  mock.save.mockReset().mockResolvedValue(undefined);
});
const asOf = '2026-12-12';
function show(commitments: HouseholdCommitment[] = []) {
  const settings = { ...DEMO_SETTINGS, commitments };
  const baseline = renderHook(() => useMasterCalculations()).result.current.calculateMasterData(DEMO_PLANS, settings, asOf)!;
  const facts = nextDollarContext(baseline, DEMO_PLANS, settings, asOf);
  return render(<HouseholdChanges settings={settings} facts={facts} baseline={baseline} plans={DEMO_PLANS}/>);
}
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const change = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function compare() {
  fireEvent.click(screen.getByLabelText(/checked take-home/));
  click('Portfolio deposit');
  change(/Destination account/, 'demo-rebalance');
  change(/Requested amount/, '500');
  fireEvent.click(screen.getByLabelText(/confirm eligibility/));
  click('Review this change');
}

it('requires explicit adoption, preserves edits on failure and retries the same ID', async () => {
  show();
  compare();
  expect(screen.getByText(/Financial assets in/)).toBeVisible();
  expect(mock.save).not.toHaveBeenCalled();
  click('Dismiss');
  expect(screen.getByLabelText(/Requested amount/)).toHaveValue(500);
  click('Review this change');
  change(/Effective month/, '2027-01');
  mock.save.mockRejectedValueOnce(new Error('Commit denied'));
  click('Adopt into household');
  expect(await screen.findByRole('alert')).toHaveTextContent('Commit denied');
  expect(screen.getByLabelText(/Effective month/)).toHaveValue('2027-01');
  click('Adopt into household');
  await waitFor(() => expect(screen.queryByText('Adopt into household')).not.toBeInTheDocument());
  expect(mock.save).toHaveBeenCalledTimes(2);
  const saved = mock.save.mock.calls[1][0].record;
  expect(saved).toMatchObject({ proposalId: mock.save.mock.calls[0][0].record.proposalId, label: 'Portfolio deposit',
    grossMonthly: 500, channel: 'bank', destinationAccountId: 'demo-rebalance', sourceId: 'demo-budget',
    effectiveDate: '2027-01-01', allocation: { cash: 500 } });
});

it.each(['guest','demo'])('allows review and dismissal with no persistence in %s mode', kind => {
  mock.kind = kind;
  show();
  compare();
  expect(screen.queryByText('Adopt into household')).not.toBeInTheDocument();
  click('Dismiss');
  click('Reset preview');
  expect(mock.save).not.toHaveBeenCalled();
});

it('rejects a stale profile before calling the transaction', () => {
  show();
  compare();
  mock.current = false;
  click('Adopt into household');
  expect(mock.save).not.toHaveBeenCalled();
});

it('blocks a short withdrawal and never creates a record from a preview', () => {
  show();
  fireEvent.click(screen.getByText(/Schedule a pay change/));
  change(/^Source/, 'demo-rebalance');
  change(/Withdrawal amount/, '1500000');
  click('Review schedule');
  expect(screen.getByText(/Withdrawal short by/)).toBeVisible();
  expect(screen.getByText('Adopt into household')).toBeDisabled();
  click('Dismiss');
  expect(mock.save).not.toHaveBeenCalled();
});

it('reverses by original id with one explicit click', async () => {
  const r: HouseholdCommitment = { proposalId: 'id', label: 'Reserve', kind: 'liquidity', sourceId: 'demo-budget',
    channel: 'bank', status: 'active', grossMonthly: 50, effectiveDate: '2026-12-01' };
  show([r]);
  click('Reverse change');
  await waitFor(() => expect(mock.save).toHaveBeenCalledWith(expect.objectContaining({ record: r, reverse: true })));
});
