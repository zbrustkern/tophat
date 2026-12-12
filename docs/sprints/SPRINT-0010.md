# Sprint 0010 · Adopt one change from the unified dashboard

## Pyramid Index

- **L0** · Compare household outcomes and choose whether to update the baseline.
- **L1** · Use one proposal ID through cash flow, account allocation, target progress and withdrawal events.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance) · [Local results](#local-results)

## Implementation plan

Show before and after, source assumptions, unresolved claims and changes to downstream milestones. Include explicit dates for job changes, deposits and withdrawals. Use a versioned transaction on acceptance with idempotent transfer IDs. Retain standalone scenarios and support reversal. Verify all affected readers and snapshots.

## Acceptance

Dismiss, reset, failure, stale inputs and switching profile leave the baseline intact. A repeated acceptance counts once. A home withdrawal reduces the account available to retirement. No brokerage orders.

## Local results

### Review and adoption

In Dashboard → Next Dollar, choose a priority and select **Review this change**. The review calculates that priority alone against the saved household, capped at its previewed amount. It shows sources, dates, monthly surplus, account and household assets at the milestone, and changes to linked goal funding. Other preview rows remain local. **Dismiss** preserves the comparison. **Adopt into household** saves a schedule. **Reverse change** deactivates it by proposal ID.

- Account type and funding channel are independent. A direct retirement account deposit needs confirmed annual room and uses take-home cash with no assumed tax benefit. Payroll must match the source tax treatment. Sequential allocation previews carry updated holdings and speculative exposure into later household comparisons.
- The [transaction](../../src/lib/saveCommitment.ts) reads the latest settings and supplied nonvariant plan inputs, including legacy detail documents. It checks the current profile and expected revision. One merge writes commitments and increments commitmentVersion. Retries reuse the proposal ID. Reversed IDs remain reserved. The current bound is 100 records including reversals. Both Firestore rule files validate the list size and integer revision. Individual record validation is in the client.
- Adoption changes only household settings. Original Income, Savings, Budget, Portfolio and historical snapshot documents retain their inputs. A plan or settings change resets a pending review. Demo and guest profiles can compare and dismiss only.

### Projection conventions

- [Monthly events](../../src/lib/calculations/commitments.ts) use the first day as the month identifier, inclusive start and end months, and month-end flows. A new preview starts at the current balance. Prior months are assumed reflected in current inputs. There is no transaction import or reconciliation of actual settlement.
- Next Dollar contributions cover up to 12 months per adoption. Extra debt payments and withdrawals are one-time. A salary change replaces gross pay at a selected job for the specified months. Raises restart on the anniversary, with the original savings election, automatic escalation and employer match formula. Employer changes between distinct job IDs remain household source decisions.
- [Household projections](../../src/lib/calculations/householdTimeline.ts) use current annualized pay for the monthly display and aggregate dated changes before annual household tax. Existing observed pay is unchanged. A provisional cost uses the supplied marginal rate. A changed observation stops that adjustment and flags reconciliation. Adopted employee amounts and match are scheduled as reviewed. Overlapping annual payroll ceilings are checked again.
- Account growth precedes deposits and then withdrawals. Explicit withdrawals are limited to selected taxable accounts outside cash reserves and protect the cash floor. A shortfall blocks adoption. The remaining principal compounds forward and shared claims fall proportionally. Withdrawal taxes and fees are outside this model. At 10% annual growth, $100,000 less a $30,000 draw after year one ends year two at $88,000 versus $121,000 without the draw.
- First-deposit class allocations illustrate the policy. Portfolio balances continue to use their account return assumption. No security orders, actual transfers or brokerage connections are involved.

### Verification

516 tests in 44 files, TypeScript, lint, the local production build and six PlannerPy snapshot tests passed. Chrome exercised demo payroll, Portfolio, salary and withdrawal reviews at 320, 390, 768 and 1440 pixels. The local Firestore emulator checked owner access, size, type, revision, concurrent retries, stale inputs, reversal, replay and unchanged source plans using the real transaction function. Signed-in adoption was checked through tests and the emulator. No staging or production deployment was made.
