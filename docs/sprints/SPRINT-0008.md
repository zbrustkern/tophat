# Sprint 0008 · Compare a contribution against investment policy

## Pyramid Index

- **L0** · See where a deposit would reduce drift without requiring sales.
- **L1** · Use reconciled goals, horizons, account types and protected liquidity. Accept manual equivalents in Portfolio.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance)

## Implementation plan

Capture strategic class weights, rebalance bands and location constraints for each account and the whole household. Separate protected cash from deployable cash. Protect near-term withdrawals and show the affected goal. Compare the default contribution-only approach with a bounded tactical illustration. Make VIX and drawdown independent opt-ins. Keep unknown tax costs visible and require cost basis, holding periods and explicit assumptions before showing estimated costs of any hypothetical sales.

## Acceptance

Start with a taxable account and a $500 deposit. No sales in the default comparison. Dollar changes plus residual cash equal $500, even if drift remains. Show local compare, reset and exit with zero writes. Keep a reserve intact at all index levels.

## Local results

- Portfolio → Compare a deposit starts with a one-time $500 example. The comparison freezes the draft and selected sources. Reset clears scenario and sale inputs. Exit returns to the draft. Saving an account policy or a household policy requires a separate explicit save in Portfolio or Settings.
- The account sets the destination. Optional household targets and location restrictions can narrow eligible gaps within that account. The model leaves all existing holdings in place. It allocates cents first to eligible classes outside the band, then to remaining gaps. Cash plus investment changes equals the deposit. The starting band is two percentage points. Existing speculative holdings count against the cap.
- A 12-month window protects near-term selected Savings and College needs in addition to the account floor. Shared needs follow assigned opening principal. Longer horizons remain visible. Unresolved linked claims keep the deposit in cash. A designated Cash Reserve keeps the entire deposit and counts its emergency goal once. These are planning assumptions. No withdrawal or transfer is scheduled.
- In the $1.25M demo, today's $100,000 cash is below the $125,050 post-deposit target. The baseline therefore holds the entire $500 in cash. At VIX 35 the illustration shifts the target by five percentage points and the $500 goes to the bond gap. The saved $2,000 monthly assumption stays unchanged. A four-percent drawdown shifts cash down by one percentage point. The combined shift is capped at five points and never overrides protected cash.
- A separate taxable sale illustration waits for amount, basis, holding classification, rate and fees. It models positive gain before fees at the supplied rate, adds fees separately and assumes no tax benefit from losses. There is no tax-lot selection or execution.
- 319 tests in 38 files passed, including 500 deposit cases in a cents-conservation test. Type checking, lint and the local production build passed. Chrome checked the demo comparison, expanded controls and Settings at 320, 390, 768 and 1440 pixels. Component tests verified zero calls to the mocked persistence layer during comparison, reset and exit.
- [0009](SPRINT-0009.md) owns choosing among accounts and confirming monthly capacity. Next Dollar remains paused. No deployment or CI changes were made.
- Review follow-up applies the bounded overlay to both account and enabled household targets while preserving protected cash. Empty accounts share near-term needs using their normalized claims with deterministic penny rounding. Both rule files now require a map when householdPolicy is present. All 23 focused tests and local emulator checks passed.
