# Sprint 0009 · Explain the next available dollar

## Pyramid Index

- **L0** · Compare eligible uses for a verified monthly surplus.
- **L1** · Use explicit user priorities, eligibility, remaining annual room, employer match, debt, liquidity and remaining dated goal gaps.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance) · [Local results](#local-results)

## Implementation plan

Replace the legacy score waterfall. Separate take-home cost from gross transfer, tax effect and match. Recompute payroll tax once for modeled changes. Require an explicit bridge for observed net pay. Explain unmet goals and missing facts. Preview potential account deposits using the same contribution-only allocator as Portfolio.

## Acceptance

A $12,000 annual surplus supports at most $1,000 monthly cash cost. A $1,005 target with $1,000 already funded leaves $5 before tax adjustments. Unknown eligibility never creates a destination. A proposal causes no writes.

## Execution boundaries

- Use the selected household cash flow and a confirmed monthly budget. Distinguish unavailable inputs from zero. Missing links block affected destinations. Resolve eligibility and remaining annual room before offering a deposit.
- Estimate each incremental payroll change from the cumulative filing-unit tax delta. Observed net pay needs an explicit marginal rate. Keep annual room, repeatable monthly amounts and employer match separate.
- Share the Portfolio deposit calculation. Preview local changes only. Leave adoption and scheduled writes for 0010.

## Local results

Open Dashboard → Next Dollar. Check take-home pay, spending and commitments, then add priorities in the order to fund them. Confirm each use. Move a priority up or down and compare take-home cost, gross contribution, estimated tax savings, employer match and monthly cash remaining. Reset discards the preview. A change in profile or resolved inputs also clears it.

- [Household inputs](../../src/lib/nextDollarContext.ts) come from the Budget and selected plans. A missing budget, unavailable pay, conflicting earners or unresolved payroll references prevent a cash proposal. Broken links and unconfirmed splits identify affected goals. A dated College goal uses the months left to enrollment.
- [Next Dollar](../../src/lib/calculations/nextDollar.ts) allocates whole cents within one monthly budget. A $12,000 annual surplus allows $1,000 per month. A $1,005 requirement with $1,000 confirmed funding leaves $5. A mapped paycheck includes current employee funding and match once. Other existing funding needs explicit confirmation. Goal requirements and standalone deposit assumptions alone are never scheduled payments.
- Payroll uses a repeating 12-month illustration. Subtract selected scheduled employee deposits from the confirmed shared annual ceiling, then apply any tighter job limit. Multiple jobs require source limits. Enter ceilings net of outside commitments. Education accounts require remaining room. The app does not look up legal limits, eligibility or year-to-date balances.
- [Payroll estimates](../../src/lib/calculations/payrollDelta.ts) compare annual filing-unit taxes before and after cumulative pre-tax proposals using the existing simplified tax engine. Observed net pay requires a supplied marginal rate. A $500 pre-tax example at an assumed 24% shows $380 take-home cost and $120 estimated tax savings. Employer match is additional funding and never contributes to spendable surplus.
- Each paycheck, account and goal can be assigned once. Portfolio previews compare the gross new deposit against the original holdings and policy. They exclude match and use no tactical overlay. A debt payment is capped at the entered balance. Priority order is user-defined and no account is created automatically.
- The full local suite passed 410 tests in 41 files, TypeScript, lint and a production build. Six PlannerPy tests passed. Local Chrome exercised the demo dashboard, Portfolio and Settings at 320, 390, 768 and 1440 pixels. Component tests verified no Firestore or local storage writes while reordering and resetting. The matching rule files passed the local Firestore emulator checks.
- [0010](SPRINT-0010.md) covers adoption, dates and a combined projection. CI/CD remains a separate [release prerequisite](ROADMAP.md#release-coordination). No live account, deployment or brokerage action was used.
