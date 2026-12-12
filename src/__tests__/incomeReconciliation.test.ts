import { describe, expect, it } from 'vitest';
import type { GlobalSettings, IncomePlan, IncomeReplacement } from '@/types/chart';
import { reconcileIncome, incomeInclusion, clearIncomeReplacements } from '@/lib/incomeReconciliation';
import { selectHousehold } from '@/lib/householdSelection';
import { inclusion, jobDraft } from '@/lib/dashboardPlans';
import { projectIncome } from '@/lib/calculations/retirement';
import { useMasterCalculations } from '@/hooks/useMasterCalculations';

const settings: GlobalSettings = { incomes: [], payors: ['A', 'B'], currentAge: 55, retirementAge: 65,
  taxRate: 0, returnRate: 0, withdrawalRate: .04, inflationRate: 0,
  filingStatus: 'MarriedJointly', stateOfResidence: 'TX', dependents: 2 };
const estimate: IncomePlan = { id: 'estimate', planName: 'Quick estimate', planType: 'income', membership: 'baseline', lastUpdated: new Date(0),
  details: { householdEstimate: true, income: 200000, balance: 50000, saveRate: .1, taxRate: 0, returnRate: 0,
    raiseRate: 0, autoEscalateSavings: false, useGlobalSettings: false, timelineYears: 10 } };
const job: IncomePlan = { ...jobDraft(estimate), id: 'job', planName: 'Job A', membership: 'standalone',
  details: { ...jobDraft(estimate).details, income: 132000, timelineYears: 2, payorId: 'A' } };
const portion: IncomeReplacement = { entityId: job.id, mode: 'portion', replacesEntityId: estimate.id, annualAmount: 120000 };
const selected = (plans: IncomePlan[], claims: IncomeReplacement[]) => selectHousehold(plans, {
  incomePlanIds: plans.map(p => p.id), incomeReplacements: claims
});

describe('explicit income reconciliation', () => {
  it('keeps the $80k unclaimed estimate, its horizon, original inputs and one opening balance', () => {
    const snapshot = JSON.stringify([estimate, job]);
    const patch = incomeInclusion(job, [estimate], {}, portion);
    expect(patch).toEqual({ incomePlanIds: ['estimate', 'job'], incomePlanId: '', incomeReplacements: [portion] });
    const household = selectHousehold([estimate, job], patch);
    expect(household.incomeSources).toEqual([estimate, job]);
    expect(household.income[0].details).toMatchObject({ income: 80000, timelineYears: 10, balance: 50000 });
    expect(household.incomeProvenance.map(p => p.text).join(' ')).toMatch(/80,000\/year remains/);
    const data = useMasterCalculations().calculateMasterData([estimate, job], { ...settings, activePlans: patch })!;
    expect(data.waterfall.grossIncome).toBe(212000);
    expect(data.totalAssets).toBe(50000);
    expect(data.trajectory[0].savingsBalance).toBeCloseTo(71200);
    expect(data.trajectory[2].income).toBe(80000);
    expect(data.milestone?.year).toBe(new Date().getFullYear() + 10);
    expect(projectIncome(estimate, settings, 2026)[1].income).toBe(200000);
    expect(JSON.stringify([estimate, job])).toBe(snapshot);
    expect(jobDraft(estimate).details.balance).toBe(0);
  });

  it('scales fixed estimate contributions and preserves growth of the remaining estimate', () => {
    const fixed = { ...estimate, details: { ...estimate.details, saveMode: 'fixed' as const, saveAmount: 20000, raiseRate: .1 } };
    const residual = selected([fixed, job], [portion]).income[0];
    expect(residual.details.saveAmount).toBe(8000);
    expect(projectIncome(residual, settings, 2026)[2].income).toBe(88000);
  });

  it('supports multiple portions and side gigs for the same payor without merging identities', () => {
    const second = { ...job, id: 'second', planName: 'Job B', details: { ...job.details, income: 80000 } };
    const gig = { ...second, id: 'gig', planName: 'Consulting', details: { ...second.details, income: 10000 } };
    const claims: IncomeReplacement[] = [portion,
      { entityId: second.id, mode: 'portion', replacesEntityId: estimate.id, annualAmount: 80000 },
      { entityId: gig.id, mode: 'additional' }];
    for (const plans of [[estimate, job, second, gig], [gig, second, job, estimate]]) {
      const result = selected(plans, claims);
      expect(result.issues).toEqual([]);
      expect(result.income.reduce((sum, p) => sum + p.details.income, 0)).toBe(222000);
      expect(result.income.reduce((sum, p) => sum + p.details.balance, 0)).toBe(50000);
      expect(result.income.find(p => p.id === estimate.id)?.details.timelineYears).toBe(0);
    }
  });

  it('permits deliberate whole replacement and a subsequent job change without changing entity IDs', () => {
    const whole: IncomeReplacement = { entityId: job.id, mode: 'whole', replacesEntityId: estimate.id };
    const initial = selected([estimate, job], [whole]);
    expect(initial.income.map(p => p.details.income)).toEqual([0, 132000]);
    const nextJob = { ...job, id: 'new-employer', planName: 'New employer', details: { ...job.details, income: 140000 } };
    const claims: IncomeReplacement[] = [portion, { entityId: nextJob.id, mode: 'whole', replacesEntityId: job.id }];
    const result = selected([estimate, job, nextJob], claims);
    expect(result.income.map(p => p.id)).toEqual(['estimate', 'new-employer']);
    expect(result.income.reduce((sum, p) => sum + p.details.income, 0)).toBe(220000);
    expect(result.incomeSources.map(p => p.id)).toEqual(['estimate', 'job', 'new-employer']);
    expect(result.issues).toEqual([]);
    expect(inclusion(job, result)).toBeNull();
  });

  it('keeps the joint household tax calculation intact', () => {
    const zero = { ...estimate, details: { ...estimate.details, balance: 0, saveRate: 0, useGlobalSettings: true } };
    const salary = { ...job, details: { ...job.details, income: 120000, saveRate: 0, useGlobalSettings: true } };
    const activePlans = incomeInclusion(salary, [zero], {}, portion);
    const data = useMasterCalculations().calculateMasterData([zero, salary], { ...settings, activePlans })!;
    expect(data.waterfall).toMatchObject({ grossIncome: 200000, taxes: 19000, takeHome: 181000 });
  });

  it.each([NaN, Infinity, -1, 0, 200001])('rejects an invalid or excessive portion %s', annualAmount => {
    const claim = { ...portion, annualAmount } as IncomeReplacement;
    expect(() => incomeInclusion(job, [estimate], {}, claim)).toThrow(/claim/i);
    const result = selected([estimate, job], [claim]);
    expect(result.income).toEqual([estimate]);
    expect(result.issues.join(' ')).toMatch(/not applied/);
  });

  it('surfaces missing sources, missing claimants, duplicate, overlapping and ambiguous claims', () => {
    expect(selected([estimate], [portion]).issues.join(' ')).toMatch(/missing or excluded/);
    expect(selected([job], [portion]).income).toEqual([]);
    expect(selected([job], [portion]).issues.join(' ')).toMatch(/replaced source/);
    expect(selected([estimate, job], []).income).toEqual([estimate]);
    expect(selected([estimate, job], []).issues.join(' ')).toMatch(/choose what this job replaces/);
    expect(selected([estimate, job], [portion, portion]).issues.join(' ')).toMatch(/duplicate/);
    const second = { ...job, id: 'second' };
    const conflicting: IncomeReplacement = { entityId: second.id, mode: 'whole', replacesEntityId: estimate.id };
    expect(selected([estimate, job, second], [portion, conflicting]).income).toEqual([estimate]);
    const excessive = { ...portion, entityId: second.id };
    expect(selected([estimate, job, second], [portion, excessive]).issues.join(' ')).toMatch(/exceeds/);
  });

  it('rejects cycles and downstream replacements of unresolved sources', () => {
    const second = { ...job, id: 'second' };
    const cycle: IncomeReplacement[] = [
      { entityId: job.id, mode: 'whole', replacesEntityId: second.id },
      { entityId: second.id, mode: 'whole', replacesEntityId: job.id }
    ];
    expect(selected([job, second], cycle).income).toEqual([]);
    expect(selected([job, second], cycle).issues.join(' ')).toMatch(/cycle/);
    expect(selected([job, second], [portion, cycle[1]]).issues.join(' ')).toMatch(/unresolved claim/);
  });

  it('preserves old explicit selection, empty selection, singular conflicts and variants', () => {
    const variant = { ...job, id: 'variant', membership: 'variant' as const };
    expect(selectHousehold([estimate, job]).income).toEqual([estimate]);
    expect(selectHousehold([estimate, job], { incomePlanIds: [estimate.id, job.id] }).income).toEqual([job]);
    const legacyMixed = selectHousehold([estimate, job], { incomePlanIds: [estimate.id, job.id] });
    expect(inclusion(estimate, legacyMixed)?.label).toBe('Replace all jobs');
    expect(selectHousehold([estimate, job], { incomePlanIds: [], incomeReplacements: [portion] }).income).toEqual([]);
    expect(selectHousehold([estimate, job], { incomePlanIds: [job.id], incomePlanId: estimate.id }).issues.join(' ')).toMatch(/conflicting/);
    expect(selectHousehold([estimate, variant], { incomePlanIds: [estimate.id, variant.id],
      incomeReplacements: [{ ...portion, entityId: variant.id }] }).income).toEqual([estimate]);
    expect(() => incomeInclusion(variant, [estimate], {}, { ...portion, entityId: variant.id })).toThrow();
  });

  it('clears the stored array on a deliberate Settings selection instead of reviving claims', () => {
    const active = { incomePlanIds: ['estimate', 'job'], incomeReplacements: [portion] };
    const cleared = { ...active, ...clearIncomeReplacements() };
    expect(cleared.incomeReplacements).toEqual([]);
    expect(selectHousehold([estimate, job], cleared).issues.join(' ')).toMatch(/choose what/);
    expect(reconcileIncome([estimate, job], [portion])).toEqual(reconcileIncome([estimate, job], [portion]));
  });
});
