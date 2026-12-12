# Sprint 0001 Intent: Preserve the baseline when asking what if

## Seed

> I completely agree and like this plan. One tidbit of history- this all started with just two planners - independent unconnected views- income and savings. Both were retirement focused one was driven by how much am I saving right now (income) will give me what in retirement? And you could tweak it. The other backed in from a retirement income goal into what you needed to save today (savings though actually should have in retrospect been named the opposite). Both of these views are important but the original goal was scenario planning- what if I save an extra 2%? What if I want an extra $2/month in retirement? Etc. that was always the ultimate goal it just got more comprehensive. Please use the sprint planning skill to map this out using codex into and I’ll copy/paste in antigravity to get a second opinion before we build. Thanks!

## Planning lanes

Use Codex (gpt-6-astra) for this proposal. The owner plans to request a separate Antigravity opinion before implementation. No automated Gemini review.

## Context

- First tracked sprint. The owner accepted the recovery order in [the review](../../widget-review.md). Keep safe drafts first, College as the first complete calculator, then Income and Savings as independent retirement experiences. Show how the other five tools follow.
- At 20b8eef (2024) the two planners asked complementary questions with different withdrawal math. At 0037dbb (June 2026) College answered the forward question correctly. Use history for product intent and compatibility fixtures.
- At 7a70819, the selector redirects explicit new drafts, the library sends empty users to setup and House cards open College. Some views silently count what-if plans. The same income can be both an alternative and a second earner in different contexts.
- Shared navigation touches six routes. A saved copy can change the implicit single-plan selection. Avoid account writes when experimenting. The previous review includes local synthetic failures and the test baseline.
- No chapter or semantic index is configured. Scope this as planning for review, without building features or touching services.

## Pyramid Index

- L0 — Safely compare a change against a fixed starting point in one independent tool at a time.
- L1 — Make new drafts safe. Prove the first complete workflow with College. Preserve both retirement directions. Gate integration on verified outputs.
- L2 — See Context for history, Relevant Codebase Areas for seams, and Success Criteria and Open Questions for checks.

## Semantic Index

Not configured. See [configuration](../../SEMANTIC-INDEX.md). No external retrieval.

## Chapter Context

No chapter link selected. There is no chapter ledger.

## Recent Sprint Context

First sprint. Use the four-digit ID expected by the YAML ledger.

## Relevant Codebase Areas

- src/app/page.tsx, src/app/{income,savings,college,house,budget,tactical-allocation}/page.tsx, src/components/PlanSelector.tsx, PlanPreview.tsx, src/hooks/usePlanNavigation.ts and usePlanManagement.ts, src/contexts/{Plans,Settings}Context.tsx.
- src/components/{Income,Savings,College}Planner.tsx and corresponding charts, src/types/chart.ts, src/hooks/usePlanCalculations.ts. Income's 25 years and 30/40-year comparisons conflict. Savings reads an annual target. College can report a post-drawdown result instead of the enrollment balance.
- src/hooks/use{Budget,Master}Calculations.ts, src/components/NextDollarRecommendations.tsx, src/lib/allocationEngine.ts and src/hooks/useWizardGenerator.ts. Identify immediate containment boundaries separately from later repair.

## Constraints

Follow .agents/AGENTS.md. Planning documents only. No edits to source, tests, rules, deployment, or data. No approval for implementation. Keep routes and old records, preserve a locally usable planner without a household setup. Defer dashboard design, recommendations and migration to finance.notzeke.com.

## Success Criteria

Produce one small executable sprint and a sequenced roadmap, including acceptance checks for each tool. Specify the effect of 10% to 12% savings and a literal $2/month retirement increase with a hand-checkable example. Separate immutable baseline, editable scenario, saved plan and household selection. Include a clear human review stop.

## Open Questions

How small can the first sprint be? Can a second scenario be explored without changing household totals? What should be shared between the two independent views? How can matching cases be verified without requiring the views to link? What should Antigravity challenge?
