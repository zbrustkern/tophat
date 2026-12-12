import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WizardProvider, useWizard } from '@/components/onboarding/WizardProvider';
import Step7Processing from '@/components/onboarding/Step7_Processing';
import { useWizardGenerator } from '@/hooks/useWizardGenerator';
import type { GlobalSettings } from '@/types/chart';

const fixture = vi.hoisted(() => ({
  kind: 'account', current: true, commit: vi.fn(), writes: vi.fn(), accept: vi.fn(),
  settings: { taxRate: .19, returnRate: .06, withdrawalRate: .035, activePlans: { housePlanId: 'keep' } } as GlobalSettings
}));
vi.mock('@/lib/firebase/clientApp', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  writeBatch: () => ({ set: fixture.writes, commit: fixture.commit })
}));
vi.mock('@/contexts/FinanceScope', () => ({ useFinanceScope: () => ({
  scope: { kind: fixture.kind, uid: 'alice' }, isCurrentScope: () => fixture.current
}) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: fixture.settings, loading: false }) }));
vi.mock('@/contexts/PlansContext', () => ({ usePlans: () => ({ acceptSavedPlan: fixture.accept }) }));

beforeEach(() => {
  fixture.kind = 'account'; fixture.current = true;
  vi.clearAllMocks(); fixture.commit.mockReset().mockResolvedValue(undefined);
});

function setup() {
  return renderHook(() => ({ wizard: useWizard(), generator: useWizardGenerator() }), { wrapper: WizardProvider });
}

describe('Optional setup', () => {
  it('previews a fast-start plan without any writes, including zero income', () => {
    const { result } = setup();
    expect(result.current.generator.plans).toHaveLength(1);
    act(() => result.current.wizard.updateState({ primaryIncome: 0, startingBalance: 0 }));
    expect(result.current.generator.plans[0]).toMatchObject({ membership: 'standalone',
      details: { income: 0, balance: 0, taxRate: .19, returnRate: .06, timelineYears: 35 } });
    expect(fixture.commit).not.toHaveBeenCalled();
  });
  it('commits distinct jobs, one opening balance, accounts and correctly linked goals in one batch', async () => {
    const { result } = setup();
    act(() => {
      const w = result.current.wizard;
      w.addIncome({ source: 'Job A', amount: 80000, expectedGrowth: .04 });
      w.addIncome({ source: 'Job B', amount: 60000, expectedGrowth: .02 });
      w.addAsset({ name: '529', type: 'Brokerage', isPlaceholder: false,
        holdings: [{ id: 'h', ticker: 'T', price: 100, shares: 10, riskTier: 'core' }] });
      w.addDebt({ name: 'Auto', type: 'Auto Loan', payment: 200, balance: 8000, rate: .04 });
    });
    const assetId = result.current.wizard.state.assets[0].id;
    act(() => {
      for (const [type, name] of [['house', 'Down payment'], ['target_amount', 'Trip'], ['college', '529 goal'], ['income_stream', 'Annual income']] as const) {
        result.current.wizard.addGoal({ name, type, targetAmount: 60000, timelineYears: 10, childAge: 8, linkedAssetIds: type === 'college' ? [assetId] : [] });
      }
    });
    const plans = result.current.generator.plans;
    expect(plans.map(p => p.planType)).toEqual(['income', 'income', 'budget', 'rebalance', 'savings', 'savings', 'college', 'savings']);
    expect(plans[0].details).toMatchObject({ balance: 25000, income: 80000, raiseRate: .04 });
    expect(plans[1].details).toMatchObject({ balance: 0, income: 60000, raiseRate: .02 });
    expect(plans[4].details).toMatchObject({ goalType: 'target_amount', targetAmount: 60000 });
    expect(plans[6].details).toMatchObject({ calculationMode: 'contribution', targetDollarBasis: 'enrollment', childAge: 8, collegeAge: 18, linkedPortfolioIds: [plans[3].id] });
    expect(plans[7].details).toMatchObject({ goalType: 'income_stream', desiredIncome: 60000, retirementAge: 40 });
    await result.current.generator.generateAndSave();
    expect(fixture.commit).toHaveBeenCalledTimes(1);
    expect(fixture.writes).toHaveBeenCalledTimes(plans.length);
    for (const [ref, data] of fixture.writes.mock.calls) {
      expect(ref).toMatch(/^users\/alice\/plans\//);
      expect(data.membership).toBe('standalone');
      expect(data).not.toHaveProperty('sourcePlanId');
      expect(data).not.toHaveProperty('activePlans');
    }
    expect(fixture.settings.activePlans).toEqual({ housePlanId: 'keep' });
  });
  it('retries a failed atomic commit with the same IDs and coalesces concurrent and duplicate submits', async () => {
    const { result } = setup();
    fixture.commit.mockRejectedValueOnce(new Error('Offline'));
    await expect(result.current.generator.generateAndSave()).rejects.toThrow('Offline');
    expect(fixture.accept).not.toHaveBeenCalled();
    await Promise.all([result.current.generator.generateAndSave(), result.current.generator.generateAndSave()]);
    await result.current.generator.generateAndSave();
    expect(fixture.writes.mock.calls[0]).toEqual(fixture.writes.mock.calls[1]);
    expect(fixture.commit).toHaveBeenCalledTimes(2);
    expect(fixture.accept).toHaveBeenCalledTimes(1);
  });
  it.each(['demo', 'guest', 'loading'])('keeps %s preview local', async kind => {
    fixture.kind = kind;
    const { result } = setup();
    expect(result.current.generator.plans.length).toBe(1);
    await expect(result.current.generator.generateAndSave()).rejects.toThrow();
    expect(fixture.writes).not.toHaveBeenCalled();
  });
  it('rejects a stale scope and invalid input without staging any writes', async () => {
    const { result } = setup();
    fixture.current = false;
    await expect(result.current.generator.generateAndSave()).rejects.toThrow();
    fixture.current = true;
    act(() => result.current.wizard.updateState({ retirementAge: 5 }));
    await expect(result.current.generator.generateAndSave()).rejects.toThrow(/retirement/);
    expect(fixture.writes).not.toHaveBeenCalled();
  });
  it('renders the final review without auto-saving and retains the preview after a rejected save', async () => {
    fixture.commit.mockRejectedValueOnce(new Error('Permission denied'));
    const mounted = render(<WizardProvider><Step7Processing /></WizardProvider>);
    mounted.rerender(<WizardProvider><Step7Processing /></WizardProvider>);
    expect(fixture.commit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save plans to library' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Permission denied'));
    expect(screen.getByText('Primary income')).toBeVisible();
    expect(fixture.commit).toHaveBeenCalledTimes(1);
  });
});
