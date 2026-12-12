# Sprint 0001: Try a change without losing the original

**Implemented locally · December 12, 2026 · Tophat base 7a70819**

[Verification and screenshots](evidence/SPRINT-0001/README.md) · [Saved alternatives](SPRINT-0002.md) · [Retirement questions](SPRINT-0003.md)

The owner requested execution after Antigravity review. Keep the College demonstration and repair common data-safety boundaries in parallel.

## Pyramid Index

- **L0** — Prove in College that someone can compare two outcomes, understand the difference and undo the experiment without changing a saved plan.
- **L1**
  - Make a new College draft safe even when a saved plan already exists.
  - Answer both College questions at enrollment. Keep experimentation local.
  - Restore the two retirement questions separately. Share the math and count one funded outcome for a single goal.
  - Verify independent use and overlapping inputs for every widget before designing the combined dashboard.
- **L2** — [First demo](#use-cases) · [Implementation](#implementation-plan) · [Acceptance](#definition-of-done) · [Retirement examples](#the-two-retirement-questions) · [Later work](#proposed-sequence-after-sprint-0001)

## Overview

The feature that makes Tophat useful is asking **“What if I change just this?”** A person should see the cost today, the effect at the date that matters and the difference from their starting point. They should be able to walk away with the original intact.

Tophat began with two independent retirement planners. Income starts with current saving and projects retirement income. Savings starts with desired retirement income and solves for today's saving. Preserve both entry points. College makes a good first test because both directions have an unambiguous milestone, and the earlier calculator gives us a concrete reference.

**Long-term design revision** — [What should count in Tophat?](../household-reconciliation.md) defines when two widgets describe the same money. Review those rules before introducing saved alternatives. A widget may keep and project a local copy. Only selected accounts and confirmed flows enter the household projection. Show one progress result for the same retirement goal across both entry points.

**Sprint boundary** — One working local College comparison. Protect route identity and failed-save drafts across all six editors. Isolate demo and legacy reads, withhold unreconciled allocations, and fix the independently testable Wallet rules and snapshot adapters. The subsequent increments cover separate scenario saves, household selection and retirement calculations. Independent review of the remaining widgets and the full dashboard design are still ahead.

## Use Cases

1. **Start independently.** From an empty library, choose College without completing setup. With an existing plan A, choose New College Plan and get a fresh draft. Opening A from its card still opens A.
2. **Ask what a change buys.** Enter age 8, enrollment at 18, zero balance, zero growth and $100/month. Calculate $12,000 at enrollment. Choose **Try a change** and enter $500/month. Keep both results visible.

   | Measure | Starting point | What if | Change |
   | --- | ---: | ---: | ---: |
   | Monthly deposit | $100 | $500 | +$400 |
   | Balance at enrollment | $12,000 | $60,000 | +$48,000 |

3. **Ask the reverse question.** In a fresh calculation enter a $60,000 target in enrollment-year dollars. The answer is $500/month. Increase the target to $60,120 and see +$1/month. Never populate the planned deposit from a calculated requirement without an explicit choice.
4. **Walk away.** Reset restores the exact starting inputs and result. An experiment on a saved plan leaves its ID, inputs, timestamp and household role untouched. A guest can compare without signing in. Explain that an unsaved test ends on exit. Canceling exit preserves the work.

## Architecture

| Concept | Rule |
| --- | --- |
| Starting point | Copy validated inputs and resolved assumptions, including the date and any linked balance, when comparison begins. Keep that snapshot fixed through refreshes. |
| What-if | Edit a separate, disposable copy. Show changed inputs and signed differences against the same milestone. Reset copies the starting point again. |
| Saved plan | An explicit save outside comparison owns its ID. Keep existing save and update available in ordinary editing. No automatic writes or update of A from a comparison. |
| Household | The editor does not decide inclusion. A requirement is an estimate. A confirmed transfer has its own identity. Two jobs for one person can add. Two scenarios for one job are alternatives. |

Use a pure TypeScript function with resolved numeric inputs. React handles the form and comparison. Adapters preserve stored mode names and translate results for existing callers. Start with College-local state. Consider a shared helper only after Income demonstrates the same need.

**Calculation convention proposed for new examples.** Start at month zero with the opening balance. Apply monthly growth and then the deposit exactly once per month. Convert an effective annual return with `(1 + annualReturn)^(1/12) - 1`. Keep precision through the calculation and round only displayed amounts. In the existing `goal` mode, project the supplied monthly deposit. In `contribution` mode, solve for the monthly amount needed to reach the enrollment target. An input in today's dollars needs a labeled inflation assumption applied once. Show legacy assumptions explicitly. Do not silently reinterpret a stored target.

Return the balance at enrollment **before** withdrawals, the relevant planned or required deposit, any shortfall, the dated series and warnings. College drawdown can continue for existing consumers without determining the enrollment headline. Do not pad the standalone answer to fit a dashboard horizon.

## Implementation Plan

### 0. Contain unsafe behavior

- [x] Key editors by route identity. Remove Budget fallback and House reset on refresh. Keep failed saves recoverable and verify A → New → save B across all six.
- [x] Keep guest, demo and account settings separate. Block live writes, deletes, snapshot and backfill in demo. Withhold Next Dollar until eligible monthly surplus and commitments reconcile.
- [x] Test map-shaped wallet saves and read inline plan details before legacy fallback for snapshots. Skip empty snapshots.
- [x] Use the effective monthly dated solver with full precision. At 7% annual effective return, 120 end-of-month $1,000 deposits produce $171,051.73. Solving for $120,600 needs about $705.05. Keep numeric precision through re-projection.


### 1. Protect entry and exit

- [x] Cover the prior redirect from `/college?plan=new` to plan A and the empty-library setup loop with regression tests.
- [x] Make the route distinguish a deliberate new draft from loading, missing ID, wrong type, read failure and existing plan. Preserve unrelated parameters. Let the selector navigate on user action only. Keep ordinary route defaults compatible.
- [x] Let My Plans offer College and optional setup when empty. Guard a dirty draft during switching, Back and exit. Repeated New cannot recover the prior ID.
- [x] Verify that reading a legacy plan does not write it back. Retain the existing inline, form data and nested read paths. Keep migrations separate. Smoke-test all six users of shared routing.

### 2. Restore College’s two answers

- [x] Capture the current failure first. The form returned $0 at both deposit levels in the opening demo. In reference revision 0037dbb the forward calculation returned $12,000 and $60,000.
- [x] Extract the calculation and mode adapter. Resolve local inputs, inherited settings and optional links once. Make manual values sufficient. If a link is missing, disclose it and offer a manual input.
- [x] Use the same result for the editor headline, chart enrollment point and saved card preview. Keep current Budget and master calculation callers compatible. Record any resulting differences before release.

### 3. Compare and verify

- [x] Add Try a change, Reset and Exit comparison in College. Show the baseline, alternative and signed changes in text alongside the chart. Make the workflow keyboard accessible and readable on a narrow screen.
- [x] Keep comparison values out of save, settings, wizard, history and household paths. Show when underlying data changed and let the user deliberately start over with refreshed assumptions.
- [x] Demonstrate the cases below with fixtures and the local emulator. Record starting-point and comparison screenshots, numeric results and observed writes.

## Files Summary

| Work | Likely files relative to the Tophat repository |
| --- | --- |
| Safe entry | `src/app/page.tsx`, `src/app/college/page.tsx`, `src/hooks/usePlanNavigation.ts`, `src/components/PlanSelector.tsx` |
| Read and save boundaries | `src/contexts/PlansContext.tsx`, `src/hooks/usePlanManagement.ts` and `src/contexts/SettingsContext.tsx` for write checks |
| Calculation and compatibility | Proposed `src/lib/calculations/college.ts`, existing `src/hooks/usePlanCalculations.ts` and `src/types/chart.ts` |
| Comparison and presentation | `src/components/CollegePlanner.tsx`, `CollegeChart.tsx` and `PlanPreview.tsx` in the same directory |
| Evidence | `src/__tests__/`, `src/hooks/__tests__/` and proposed `docs/sprints/evidence/SPRINT-0001/` |

## Definition of Done

- [x] The four use cases pass for a guest and a signed-in test user where applicable. Existing-plan checks include inline and legacy records, two same-type plans and a missing or wrong-type ID.
- [x] Both headline and chart match the table. At a synthetic 1% **monthly** growth rate, two $100 month-end deposits from zero yield $201. The reverse calculation recovers $100. This catches timing errors even if both code paths share a bug.
- [x] With a fixture showing one confirmed $100/month deposit in Budget and College, solving for $500/month required leaves one $100 commitment and a $400 gap. Trying $500 and resetting changes no shared input. Check the output and absence of writes locally. Defer live household integration.
- [x] Already funded returns zero required. Enrollment today reports the balance and immediate gap. Invalid dates and impossible rates show a useful error. No negative required deposits, false success, NaN or infinity.
- [x] Unrelated snapshots and settings changes preserve the comparison. The tested open, compare, reset and exit path makes zero plan, settings or history writes, including on legacy reads. A normal failed save preserves the draft. No demo or guest comparison writes to a live account.
- [x] Existing non-College navigation and ordinary saves still work. Verify explicit New on College, then smoke-test Income, Savings, House, Budget and Portfolio. Track their existing defects separately.
- [x] Run `npm test`, `./node_modules/.bin/tsc --noEmit --incremental false` and `npm run lint -- --no-cache`. Compare with the review baseline of 28 passing tests and three hook warnings. Include browser evidence at desktop and mobile widths.
- [ ] Owner walkthrough of the three local demos remains open. This is a product review step before release.

## Risks & Mitigations

- **Shared state can write during a read.** Test mounted providers and the storage boundary. A mocked Save button alone misses the legacy copy in PlansContext.
- **A second saved plan can change household totals.** Current logic infers selection when only one plan exists. Before saving alternatives, prove that adding B cannot remove A, double count it or make B eligible for recommendations. Preserve existing households during that change.
- **Existing advice can overstate monthly allocations.** Treat the annual-to-monthly mismatch as a separate immediate release precaution. Withhold the affected dollar suggestions until allocation and rounding reconcile with verified monthly surplus. This sprint does not repair or certify financial guidance.
- **An improved formula may change a saved result.** Keep legacy input fixtures, document assumptions and compare outputs. Roll back the comparison UI independently if needed. No bulk data rewrite.

## Dependencies

Existing Next.js, TypeScript, Vitest, React Testing Library and local Firebase emulator. Use synthetic accounts and stubbed prices. No new service, Firebase consolidation, external data or production access is needed. [Widget review](../widget-review.md) contains the original evidence and storage findings.

## The two retirement questions

These are the acceptance examples for [Sprint 0003](SPRINT-0003.md). Both routes remain useful with no other plan. Keep existing URLs and stored types. Use question-led subtitles to clarify the names.

**Income — If I keep saving this way, what could I have in retirement?** Show the effect today on take-home pay and at retirement on balance and monthly income. Compare by retirement date, with a visible age and horizon. Preserve fixed and percentage contributions, employer match, Save Your Raise and reproducible stress scenarios.

**Savings — What do I need to save today for the retirement income I want?** Enter a monthly or annual target and show required savings per month, existing planned saving if supplied and the gap. Keep lump-sum goals separate. Retain legacy annual inputs and recognize older retirement records without a goal type.

### A hand-checkable pair

Use the same synthetic assumptions in each tool independently. Flat $120,000 annual salary, ten years to retirement, $0 opening balance, zero return, tax, inflation, raises, match and escalation. Assume a 4% annual withdrawal for the first retirement year. This is a software fixture. It makes no prediction about income lasting throughout retirement.

| Question | Starting point | What if | Effect |
| --- | ---: | ---: | --- |
| Income · employee saving rate | 10% | 12% | +2 percentage points |
| Monthly saving | $1,000 | $1,200 | +$200/month |
| Monthly spendable pay | $9,000 | $8,800 | −$200/month |
| Retirement balance | $120,000 | $144,000 | +$24,000 |
| Initial monthly retirement income | $400 | $480 | +$80/month |
| Savings · desired retirement income | $400/month | $402/month | +$2/month |
| Required retirement balance | $120,000 | $120,600 | +$600 |
| Required level saving today | $1,000/month | $1,005/month | +$5/month |

The two experiments start from the same baseline. An extra $2/month is $24/year. At the example withdrawal rate that takes $600 more at retirement. Over 120 deposits with no growth, the difference is $5 each month. Entering $1,005/month in Income must independently return $402/month.

**Additional checks.** At 30 years, the same $2 increase requires $600 over 360 deposits, about $1.67/month. Preserve the unrounded amount internally. At a flat 20% retirement tax on all withdrawals, a $400 net monthly goal needs $500 gross and $150,000 at 4%. Label gross and net separately. Keep retirement tax distinct from payroll tax. Test a 35-year horizon, 5% percentage-field reload, already-funded goals, zero income, zero time remaining and a dated nonzero-return example.

Require agreement only with matching dates, deposit timing, tax treatment, withdrawal assumptions and contribution schedules. A changing salary or employer match can produce a different path from level deposits. Carry the schedule into a test or label what differs. No planner needs to read the other's saved record.

**Connection check** — Use the same $1,000 payroll deposit in Income, Budget and Portfolio. Savings solves for $1,005. Show one $1,000 contribution and a $5 gap. Adopting the new target alone cannot change cash flow. Adopting the new contribution replaces $1,000 with $1,005 on its effective date. Retire the dashboard's independent retirement target and projected balance calculation once the shared calculation passes this check.

## Proposed sequence after Sprint 0001

Each row is a separate review point. The first three implementation increments are recorded in the ledger. Later rows describe review checkpoints. Pair each independent demo with the corresponding [overlap case](../household-reconciliation.md#which-source-should-win). Use test fixtures for other tools so the widget never needs a live neighbor to work.

| Increment | Demonstration before proceeding |
| --- | --- |
| Before saving alternatives | Distinguish an alternative from another real account, goal or job. Preserve legacy household selections. Exclude alternatives before fallback and aggregation. Verify adding, reordering and removing B leaves A unchanged. |
| College persistence and shared plan safety | Save A and B separately, reopen both, reject a failed write safely, preserve legacy assumptions and prove household inclusion is unchanged. Apply the proven navigation behavior to all six editors. Repair House preview routing. |
| Income | Run the 10% → 12% comparison, reset and save a variant. Show current cash impact and retirement income together. Switching the rate keeps one salary. A distinct second job still adds. |
| Savings and retirement reconciliation | Run the $400 → $402 case, matched forward check and $5 gap check. Reuse the projection for retirement. A separate $10,000 target at zero growth takes exactly five $2,000 annual deposits over five years. |
| House | A $12,000 loan over 12 months at 0% costs $1,000 principal each month. A refinance experiment leaves real bills alone. Future purchases stay goals until owned. |
| Portfolio | Ten shares at $100 equal $1,000 for holdings, links and previews. Reconcile inline and nested PlannerPy snapshot reads. Test stale prices, allocation, scanner failure and measured versus reconstructed history separately. |
| Budget | Manual take-home and bills work alone. $120,000 less $12,000 post-tax saving and no other costs leaves $9,000/month. Reconcile payors, savings and housing once. |
| Wallet | Align map-shaped card selections with rules. Save six categories and custom cards, reopen and charge each annual fee once. |
| Airline Status | Align organic points with rules. Unchanged spend stays at 120 points, with no proposed shift. Verify unreachable tiers and independent saving. |
| Optional onboarding and settings | Reuse validated inputs. Test household members versus alternatives, goal mapping, retry-safe creation, guest and demo isolation. Keep setup optional. |
| Dashboard discussion | After independent sign-off, reconcile one household with two earners, one salary alternative and two goals referencing one account. Review dated evidence, explicit priorities and remaining gaps before discussing recommendations. |
| Later identity migration | Separately rehearse finance.notzeke.com, verified UID mapping, shared minimal profile, isolated finance permissions, rollback and revocable access to approved summaries for future agents. |

## Open Questions

1. Is a local College comparison the right first demo, or should the first review cover safe navigation across all planners?
2. Should the retirement questions become primary titles? The proposal keeps Income and Savings as familiar labels.
3. Should retirement income lead with after-tax or gross? The proposed default shows after-tax when the assumptions are known, with gross alongside. Unknown tax treatment stays explicit.
4. Do the proposed replacement and allocation rules cover real households? Challenge partial overlaps, shared accounts and distinct same-amount transactions before enabling saved variants.

**Review outcome** — Keep both original retirement questions and the College milestone. See the four non-additive cases in the reconciliation guide. Separate deployment and identity migration from local execution.
