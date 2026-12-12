import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlobalSettings, IncomePlan } from '@/types/chart';
import { HouseholdIncomeChoices } from '@/components/HouseholdIncomeChoices';
import { selectHousehold } from '@/lib/householdSelection';

const fixture = vi.hoisted(() => ({ save: vi.fn(), current: true, scope: { kind: 'account', key: 'account:a', uid: 'a' } }));
vi.mock('@/lib/firebase/clientApp', () => ({ db: null }));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({ scope: fixture.scope, isCurrentScope: () => fixture.current }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ updateSettings: vi.fn() }) }));
vi.mock('@/lib/saveHouseholdInclusion', () => ({ saveHouseholdInclusion: fixture.save, selectionVersion: (value: unknown) => JSON.stringify(value ?? {}) }));
const estimate: IncomePlan = { id: 'estimate', planName: 'Household estimate', planType: 'income', membership: 'baseline', lastUpdated: new Date(0),
  details: { income: 200000, balance: 50000, householdEstimate: true, saveRate: .1, taxRate: 0, returnRate: 0, raiseRate: 0 } };
const job: IncomePlan = { ...estimate, id: 'job', planName: 'New job', membership: 'standalone',
  details: { ...estimate.details, householdEstimate: false, income: 132000, balance: 0 } };
const settings = { activePlans: { incomePlanIds: ['estimate'], housePlanId: 'keep' } } as GlobalSettings;
function editor(value = settings, plans = [estimate, job]) {
  return <HouseholdIncomeChoices key={fixture.scope.key + JSON.stringify([value, plans])} settings={value}
    plans={plans} selected={selectHousehold(plans, value.activePlans)} disabled={false}/>;
}
function choosePortion() {
  fireEvent.click(screen.getByText('Choose income inclusion'));
  fireEvent.change(screen.getByLabelText('Annual estimate covered ($)'), { target: { value: '120000' } });
}
beforeEach(() => { fixture.save.mockReset().mockResolvedValue(undefined); fixture.current = true;
  fixture.scope = { kind: 'account', key: 'account:a', uid: 'a' }; });

describe('compact income choices and save lifecycle', () => {
  it('does not write on mount, review or edits and requires an explicit coverage amount', () => {
    const view = render(editor());
    expect(fixture.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Choose income inclusion'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' }));
    expect(screen.getByRole('alert')).toHaveTextContent('positive annual portion');
    expect(fixture.save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Annual estimate covered ($)'), { target: { value: '120000' } });
    view.rerender(editor());
    expect(fixture.save).not.toHaveBeenCalled();
    expect(screen.getByText(/\$120,000\/year.*\$132,000\/year/)).toBeVisible();
  });

  it('saves only the explicit income patch and coalesces rapid clicks through acknowledgement', async () => {
    let finish!: () => void;
    fixture.save.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    render(editor()); choosePortion();
    const button = screen.getByRole('button', { name: 'Confirm income choice' });
    fireEvent.click(button); fireEvent.click(button);
    expect(fixture.save).toHaveBeenCalledTimes(1);
    expect(fixture.save.mock.calls[0][0]).toMatchObject({ uid: 'a', expected: settings.activePlans, patch: {
      incomePlanIds: ['estimate', 'job'], incomePlanId: '',
      incomeReplacements: [{ entityId: 'job', mode: 'portion', replacesEntityId: 'estimate', annualAmount: 120000 }]
    } });
    expect(fixture.save.mock.calls[0][0].patch).not.toHaveProperty('housePlanId');
    await act(async () => finish());
    fireEvent.click(button);
    expect(fixture.save).toHaveBeenCalledTimes(1);
  });

  it('retains a rejected choice for retry', async () => {
    fixture.save.mockRejectedValueOnce(new Error('Offline'));
    render(editor()); choosePortion();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Offline'));
    expect(screen.getByLabelText('Annual estimate covered ($)')).toHaveValue(120000);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' })));
    expect(fixture.save).toHaveBeenCalledTimes(2);
  });

  it('drops drafts and ignores late failures after changing profiles or selections', async () => {
    let fail!: (error: Error) => void;
    fixture.save.mockImplementation(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
    const view = render(editor()); choosePortion();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' }));
    const oldGuard = fixture.save.mock.calls[0][0].isCurrentScope;
    fixture.scope = { kind: 'account', key: 'account:b', uid: 'b' };
    view.rerender(editor());
    expect(oldGuard()).toBe(false);
    expect(screen.getByLabelText('Annual estimate covered ($)')).toHaveValue(null);
    await act(async () => fail(new Error('Old account failure')));
    expect(screen.queryByText('Old account failure')).not.toBeInTheDocument();
    choosePortion();
    view.rerender(editor({ ...settings, activePlans: { ...settings.activePlans, housePlanId: 'different' } }));
    expect(screen.getByLabelText('Annual estimate covered ($)')).toHaveValue(null);
  });

  it('keeps variants outside inclusion and offers explicit side gigs', async () => {
    render(editor(settings, [estimate, job, { ...job, id: 'variant', planName: 'Scenario', membership: 'variant' }]));
    expect(screen.queryByText('Scenario')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Choose income inclusion'));
    fireEvent.change(screen.getByLabelText('How should this job count?'), { target: { value: 'additional' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' })));
    expect(fixture.save.mock.calls[0][0].patch.incomeReplacements).toEqual([{ entityId: 'job', mode: 'additional' }]);
  });

  it('shows retained source provenance without offering it for inclusion again', () => {
    const active = { ...settings, activePlans: { incomePlanIds: ['estimate', 'job'], incomePlanId: '',
      incomeReplacements: [{ entityId: 'job', mode: 'whole' as const, replacesEntityId: 'estimate' }] } };
    render(editor(active));
    expect(screen.queryByText('Saved outside this household')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Income sources and replacements'));
    expect(screen.getByText(/replaces all earnings from Household estimate/)).toBeVisible();
    expect(screen.getByText(/Opening balance stays with this source/)).toBeVisible();
    fireEvent.click(screen.getByText('Review income choice'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' }));
    expect(fixture.save).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('already saved');
  });

  it('blocks a stale profile before saving', () => {
    render(editor()); choosePortion(); fixture.current = false;
    fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' }));
    expect(fixture.save).not.toHaveBeenCalled();
  });

  it('offers whole replacement explicitly and allows clearing broken mappings for deleted jobs', async () => {
    const view = render(editor());
    fireEvent.click(screen.getByText('Choose income inclusion'));
    fireEvent.change(screen.getByLabelText('How should this job count?'), { target: { value: 'whole' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm income choice' })));
    expect(fixture.save.mock.calls[0][0].patch.incomeReplacements).toEqual([
      { entityId: 'job', mode: 'whole', replacesEntityId: 'estimate' }
    ]);
    const changed = { ...settings, activePlans: { incomePlanIds: ['estimate'],
      incomeReplacements: [{ entityId: 'deleted', mode: 'whole' as const, replacesEntityId: 'estimate' }] } };
    view.rerender(editor(changed, [estimate]));
    fireEvent.click(screen.getByText('Income sources and replacements'));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Clear replacement choices' })));
    expect(fixture.save.mock.calls[1][0].patch).toEqual({ incomeReplacements: [] });
  });
});
