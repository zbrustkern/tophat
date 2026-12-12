import type { GlobalSettings, IncomePlan, IncomeReplacement } from '@/types/chart';

type Selection = NonNullable<GlobalSettings['activePlans']>;
export type IncomeProvenance = { entityId: string; text: string };
const money = (amount: number) => '$' + amount.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Pure household view. Saved inputs, identities and standalone projections stay intact. */
export function reconcileIncome(chosen: IncomePlan[], decisions: IncomeReplacement[] | undefined) {
  const issues: string[] = [];
  const provenance: IncomeProvenance[] = [];
  // Preserve the old explicit/implicit selection contract until the user opts in.
  if (decisions === undefined) {
    const jobs = chosen.filter(p => !p.details.householdEstimate);
    const income = jobs.length ? jobs : chosen;
    if (income.length < chosen.length) issues.push('Selected jobs replace the entire household estimate. Verify that every earner is covered.');
    return { income, issues, provenance, unresolvedEntityIds: [] as string[] };
  }
  const byId = new Map(chosen.map(p => [p.id, p]));
  const blocked = new Set<string>();
  const claims = new Map<string, IncomeReplacement>();
  const fail = (id: string, reason: string) => {
    blocked.add(id);
    issues.push(`Income claim for ${byId.get(id)?.planName ?? id}: ${reason} Claim not applied. Retained sources remain provisional.`);
  };
  for (const decision of decisions) {
    if (claims.has(decision.entityId)) fail(decision.entityId, 'ambiguous duplicate decisions.');
    claims.set(decision.entityId, decision);
    const job = byId.get(decision.entityId);
    if (!job || job.membership === 'variant') { fail(decision.entityId, 'job is missing or excluded.'); continue; }
    if (job.details.householdEstimate) { fail(job.id, 'an estimate cannot claim another source.'); continue; }
    if (decision.mode === 'additional') continue;
    if (decision.mode !== 'portion' && decision.mode !== 'whole') { fail(job.id, 'unknown replacement choice.'); continue; }
    const source = byId.get(decision.replacesEntityId);
    if (!source || source.membership === 'variant') { fail(job.id, 'replaced source is missing or excluded.'); continue; }
    if (source.id === job.id) fail(job.id, 'a job cannot replace itself.');
    if (decision.mode === 'portion' && (!source.details.householdEstimate ||
        !Number.isFinite(decision.annualAmount) || decision.annualAmount <= 0)) {
      fail(job.id, 'choose a positive annual portion of a household estimate.');
    }
  }
  const groups = new Map<string, IncomeReplacement[]>();
  for (const decision of Array.from(claims.values())) {
    if (decision.mode === 'additional') continue;
    const group = groups.get(decision.replacesEntityId) ?? [];
    group.push(decision);
    groups.set(decision.replacesEntityId, group);
  }
  for (const [id, group] of Array.from(groups.entries())) {
    const source = byId.get(id);
    if (group.length > 1 && group.some(c => c.mode === 'whole')) {
      group.forEach(c => fail(c.entityId, 'whole and other replacements overlap.'));
    }
    const total = group.reduce((sum, c) => sum + (c.mode === 'portion' ? c.annualAmount : 0), 0);
    if (source && (!Number.isFinite(source.details.income) || total > source.details.income)) {
      group.forEach(c => fail(c.entityId, 'claimed annual amount exceeds the estimate.'));
    }
  }
  // Detect cycles by identity, never by payor, label or salary. Job changes can
  // form a chain (estimate → old job → new job), but not a cycle.
  for (const id of Array.from(claims.keys())) {
    const seen = new Set<string>();
    let cursor: string | undefined = id;
    while (cursor) {
      if (seen.has(cursor)) { fail(id, 'replacement cycle needs review.'); break; }
      seen.add(cursor);
      const claim: IncomeReplacement | undefined = claims.get(cursor);
      cursor = claim && claim.mode !== 'additional' ? claim.replacesEntityId : undefined;
    }
  }
  const hasEstimate = chosen.some(p => p.details.householdEstimate);
  if (hasEstimate) {
    for (const job of chosen.filter(p => !p.details.householdEstimate && !claims.has(p.id))) {
      fail(job.id, 'choose what this job replaces or confirm it is additional income.');
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const claim of Array.from(claims.values())) {
      if (claim.mode !== 'additional' && !blocked.has(claim.entityId) && blocked.has(claim.replacesEntityId)) {
        fail(claim.entityId, 'the replaced source has an unresolved claim.'); changed = true;
      }
    }
  }
  const valid = Array.from(claims.values()).filter(c => !blocked.has(c.entityId));
  for (const claim of valid) {
    const job = byId.get(claim.entityId)!;
    const source = claim.mode === 'additional' ? undefined : byId.get(claim.replacesEntityId)!;
    provenance.push({ entityId: job.id, text: claim.mode === 'additional'
      ? `${job.planName}: additional income alongside existing sources.`
      : `${job.planName}: replaces ${claim.mode === 'whole' ? 'all earnings from' : money(claim.annualAmount) + '/year of'} ${source!.planName}.` });
  }
  const income = chosen.flatMap(plan => {
    if (blocked.has(plan.id)) return [];
    const covering = valid.filter(c => c.mode !== 'additional' && c.replacesEntityId === plan.id);
    if (!covering.length) return [plan];
    const whole = covering.some(c => c.mode === 'whole');
    const amount = whole ? plan.details.income : covering.reduce((sum, c) => sum + (c.mode === 'portion' ? c.annualAmount : 0), 0);
    const remaining = Math.max(0, plan.details.income - amount);
    const fraction = plan.details.income > 0 ? remaining / plan.details.income : 0;
    provenance.push({ entityId: plan.id, text: `${plan.planName}: ${money(remaining)}/year remains${remaining > 0 ? ' on its original horizon and assumptions' : ''}. Opening balance stays with this source.` });
    // Retain the original opening balance exactly once, at its own rate. A fully
    // replaced source has no future pay or contributions, even if the job stops earlier.
    if (remaining === 0 && plan.details.balance === 0) return [];
    return [{ ...plan, details: { ...plan.details, income: remaining,
      ...(remaining === 0 ? { timelineYears: 0 } : {}),
      ...(plan.details.saveMode === 'fixed' ? { saveAmount: (plan.details.saveAmount ?? 0) * fraction } : {})
    } }];
  });
  return { income, issues, provenance, unresolvedEntityIds: Array.from(blocked) };
}

/** A Settings selection is a fresh decision. An empty array clears Firestore's
 * merged field as well as local state, so deselect/reselect cannot revive claims. */
export function clearIncomeReplacements(): Pick<Selection, 'incomeReplacements'> {
  return { incomeReplacements: [] };
}

export function incomeInclusion(plan: IncomePlan, chosen: IncomePlan[], active: Selection,
  decision: IncomeReplacement): Selection {
  if (plan.membership === 'variant' || plan.details.householdEstimate || decision.entityId !== plan.id) {
    throw new Error('Choose an individual job outside the household.');
  }
  const sources = chosen.filter(p => p.id !== plan.id);
  const next = [...sources, plan];
  // When opting an old jobs-only selection into reconciliation, keep its existing
  // jobs independent. Never infer that they represent the same employer.
  const previous = active.incomeReplacements ?? (sources.some(p => p.details.householdEstimate) ? []
    : sources.map(p => ({ entityId: p.id, mode: 'additional' as const })));
  const incomeReplacements = [...previous.filter(c => c.entityId !== plan.id), decision];
  const resolved = reconcileIncome(next, incomeReplacements);
  const priorIssues = reconcileIncome(sources, previous).unresolvedEntityIds;
  if (resolved.unresolvedEntityIds.some(id => id === plan.id || !priorIssues.includes(id))) {
    throw new Error(resolved.issues.join(' '));
  }
  return { incomePlanIds: next.map(p => p.id), incomePlanId: '', incomeReplacements };
}
