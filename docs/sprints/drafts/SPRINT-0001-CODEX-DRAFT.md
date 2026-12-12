# SPRINT-0001 — Preserve the baseline; prove College

## Overview

Deliver one bounded sprint: safe independent drafts across existing planner routes, minimum containment of household side effects, and College as the first complete baseline/scenario workflow. Retirement calculator repairs follow separately. Keep routes and legacy records; require neither household setup nor authentication to calculate locally. Defer dashboard redesign, recommendations, migration, and new tools.

Source inspection confirms competing navigation in `PlanSelector`, Budget's existing-plan fallback, read-time writes in `PlansContext`, two target-solving College branches, and implicit household selection. This proposal does not authorize implementation.

## Use Cases

- From an empty library, open College, calculate, establish baseline A, change a local scenario B, compare, reset, explicitly save B separately, and reopen either card.
- Refresh settings or receive unrelated plans without changing either comparison. A failed save preserves editable inputs. A guest can calculate and compare without account writes; persistent guest storage is deferred.
- Subsequently, use Income to ask what current saving produces and Savings to solve backward from retirement income, independently.

**Retirement acceptance contracts for the roadmap:** synthetic nominal dollars, $120,000 constant annual salary, zero starting assets, 30 years, end-of-year deposits, 0% return/taxes/inflation, no raises/escalation/match, 4% annual withdrawal assumption. Income's 10% → 12% means **two percentage points**, $12,000 → $14,400 saved annually, $108,000 → $105,600 spendable annually, $360,000 → $432,000 at retirement, and $1,200 → $1,440/month initial retirement income. Deltas: $200/month less spendable, $72,000 more assets, $240/month more retirement income.

For Savings, $1,200 → **$1,202/month** means $14,400 → $14,424 annual target; capital = annual target / 0.04 = $360,000 → $360,600. Required annual deposits = capital / 30 = $12,000 → $12,020, a $20/year increase ($1.6667/month equivalent). Preserve cents internally. Forward-evaluating $12,020/year must recover $1,202/month without linking the views. These are initial withdrawal illustrations, not guarantees of sustained income.

## Architecture

Keep React/Firebase adapters around plain calculation functions. Distinguish:

- **Baseline:** immutable copied inputs, resolved assumptions, linked-balance snapshot, input revision, and as-of date; changes require an explicit new baseline.
- **Scenario:** editable local copy; recomputation/reset never writes or changes baseline.
- **Saved plan:** explicit persisted inputs under an ID; saving a scenario creates a new ID, leaving its source intact.
- **Household selection:** separate explicit IDs; editing, comparing, and saving never select a plan. Alternatives are not additional earners.

College accepts validated inputs and resolved assumptions without providers or the full plan list. Return enrollment balance, planned/required monthly deposits, funding gap, dated series, units, and warnings. Use effective monthly return `(1 + annualReturn)^(1/12) - 1`, end-of-month deposits, and explicit tuition inflation. Keep enrollment and subsequent drawdown separate; required saving is not a confirmed cash commitment.

## Implementation Plan

### Phase 1 — Safe navigation and containment

In `src/hooks/usePlanNavigation.ts`, make route states explicit: loading, new, existing, missing, wrong-type, error. `src/components/PlanSelector.tsx` only navigates; display “Editing plan.” Key editors by intentional route identity across `src/app/{income,savings,college,house,budget,tactical-allocation}/page.tsx`; guard dirty switches and remove Budget's fallback in `src/components/BudgetPlanner.tsx`.

Remove forced setup in `src/app/page.tsx`; make creation links use `?plan=new`. Give `src/components/PlanPreview.tsx` explicit type routing, a House summary, and an unsupported state rather than portfolio casting.

Make legacy reads non-mutating in `src/contexts/PlansContext.tsx`. In `src/hooks/usePlanManagement.ts`, reject account writes from guest/demo contexts and retain draft state on failure.

Add `src/lib/householdSelection.ts`; apply it in `useBudgetCalculations.ts` and `useMasterCalculations.ts`: arrays override legacy singular IDs, including explicit empty arrays; absent selection means unconfigured, never infer from plan counts or aggregate all portfolios. Mark affected totals incomplete. In `NextDollarRecommendations.tsx`, withhold dollar advice before calling the allocator. Keep `allocationEngine.ts` repairs and `useWizardGenerator.ts` reconstruction deferred; the independent workflow bypasses setup.

### Phase 2 — College comparison and calculation

Add `src/lib/calculations/college.ts` and `src/hooks/usePlanScenario.ts`; adapt `usePlanCalculations.ts`, `CollegePlanner.tsx`, `CollegeChart.tsx`, `PlanPreview.tsx`, and `src/types/chart.ts`. Preserve legacy mode meanings: `goal` projects supplied deposits; `contribution` solves deposits for a target. Default new drafts to local assumptions; honor stored inheritance preferences but resolve them once per comparison. Missing links require a visible manual fallback choice.

Add baseline/scenario values and deltas, Reset, Set baseline, and Save scenario as new. Store resolved calculation inputs/date in versioned College details for reproducible reopening. Keep legacy reads; no bulk migration. Handle enrollment today with current balance and immediate shortfall, not division by zero. Reject invalid rates; support zero return and already-funded targets.

### Phase 3 — Verification and review

Add focused fixtures in `src/__tests__/` and `src/hooks/__tests__/` for navigation, comparison isolation, saving, selection, and College math. Later implementation runs Vitest, TypeScript without emit/incremental output, lint, and desktop/mobile walkthroughs using synthetic data and mocked persistence. Record existing warnings separately.

## Files Summary

New: College engine, scenario hook, household selector, focused tests. Modified: six route wrappers, library, selector/preview, Budget/College editors, College chart, plan types, Plans context, persistence hook, calculation hooks, recommendation boundary. Settings remain read-only during experiments; other calculator repairs remain roadmap work.

## Definition of Done

- Age 8 → 18, zero initial balance/return/inflation: $100/$500 monthly deposits yield $12,000/$60,000; inverse $60,000 requires $500/month. Headline, chart enrollment point, and preview agree.
- Save A and B, reopen unchanged; comparison/settings refresh produces zero writes. Failed saves retain inputs. Exercise legacy records, missing links, enrollment today, unsupported types, and all six route states.
- Saving B leaves explicit household selections/totals unchanged; unconfigured households remain visibly incomplete. No dollar recommendations appear.
- **Human stop:** owner compares this draft with a separately requested Antigravity opinion before implementation; after College evidence, review again before generalizing.

## Subsequent Roadmap

1. **Income, then Savings:** implement the quantitative contracts above; align dates/horizons, percentage parsing, taxes, and withdrawal conventions. Preserve match/Save Your Raise. Verify 5% reload, finite zero-income cases, legacy retirement defaults, and exactly five $2,000 deposits for $10,000 at 0%. Share primitives, not editor state.
2. **House → Portfolio → Budget:** require $12,000/12 months at 0% = $1,000 principal/month; refinance comparison leaves bills unchanged. Ten $100 shares value at $1,000 everywhere. Budget reconciles $108,000/year to $9,000/month without duplicate saving/mortgage deductions.
3. **Wallet → Airline:** reopen six categories/custom cards, charge fees once; identical $150/month spend remains 120 points, not 240. Check unreachable tiers and independent saves.
4. Reconcile explicit households, shared assets once, then recommendations capped at verified monthly surplus. Repair onboarding/history before separately approved migration.

## Risks & Mitigations

Selection containment changes implicit totals: explain missing selections. Legacy schemas/history diverge: preserve records and defer snapshot promises. Rounding hides $2 changes: round only presentation. Capture resolved shocks for future retirement comparisons.

## Dependencies

Existing Next.js/React/Vitest stack; no new service. Use documented historical references `20b8eef` and `0037dbb` as compatibility evidence, validating math independently.

## Open Questions

Should comparison baselines persist beyond saved inputs? Antigravity should challenge sprint breadth, withdrawal compatibility, and explicit-selection behavior. Proposed defaults above allow implementation after human review.
