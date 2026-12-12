# Sprint 0007 · Reconcile sources before setting policy

## Pyramid Index

- **L0** · Explain each income, deduction and account claim once as a household becomes more detailed.
- **L1** · Replace only mapped earnings, attribute duplicate transfers, split shared assets and explain uncertainty.
- **L2** · [Income](#income) · [Transfers](#transfers) · [Accounts](#accounts)

## Implementation plan

### Income

Support replacement of an explicit portion of a Quick Start annual estimate by an individual job. Keep the unclaimed estimate and its horizon. Separate stable entity identity from substitution, including a job change versus a side gig. Allow deliberate whole replacement. Show choices on dashboard inclusion and provenance afterward. Ambiguous, missing or excessive claims must be visible. Avoid copying an opening balance twice. Retain independent scenarios, joint modeling and the existing explicit selection semantics.

### Transfers

Use stable payroll transfer identities. Allow a Budget line to explicitly reference one employee payroll contribution and show it for attribution only, including when starting with observed net pay. Do not merge by amount. Preserve independent equal transfers. Flag broken and inconsistent references, keep observed pay separate from modeled deltas and keep goal requirements out of bills. Test totals, edits, duplication and uncertainty.

### Accounts

Allocate selected accounts to named goals by explicit shares. Reject overcommitment, missing selections and ambiguous splits. Keep one account value and rate. Restrict account usage by wrapper, protect liquidity and expose assumptions in dashboard drill-down. Test the $100k 60/40 example, a broken link and the $1,000 payroll reference. Keep Next Dollar paused until eligibility and available surplus are established. See [collision rules](../household-reconciliation.md).

## Local results

- Tested a $132,000 job replacing $120,000 of a $200,000 estimate for a $212,000 total, plus distinct side jobs, chained replacements, invalid claims, Settings removal, failure and scope transitions. The current replacement spans the full projection. Midyear boundaries remain in 0010.
- Explicit employee payroll references avoid duplicate deductions in modeled and observed pay. Missing links retain the entered bill with a warning. An observed paycheck needs a new observation or an explicit bridge before payroll changes can inform Next Dollar.
- A $100,000 account split 60/40 at 10% projects to $66,000 and $44,000 after a year. The household grows the account once. Spendable proceeds, withdrawals and exceptions to modeled account uses are outside this calculation. Standalone goal planners retain full linked balances for independent experiments.
- Dashboard shows total deposit requirements before contributions. Actual payroll-to-account routing and remaining goal gaps still need confirmation before recommendations. The legacy opening-balance replacement for Income applies when selected portfolios exist.
- Shared verification with [0006](SPRINT-0006.md#local-results) passed. Transaction tests used mocked Firestore. No changes were published.
- Saving a split replaces the complete set of claims on the displayed accounts after checking for concurrent edits. Other accounts are preserved. An emergency goal can count protected Cash Reserve principal. Other goals cannot use it. Both repositories limit goalShares to a list of up to 100 entries.
- After review, the isolated 0006–0007 snapshot passed 266 tests, type checking and lint. Six PlannerPy tests passed. The local Firestore emulator accepted missing and 100-entry lists and rejected 101 entries, a map, a string and null. Both rule files match.
