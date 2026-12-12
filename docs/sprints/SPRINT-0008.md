# Sprint 0008 · Compare a contribution against investment policy

## Pyramid Index

- **L0** · See where a deposit would reduce drift without requiring sales.
- **L1** · Use reconciled goals, horizons, account types and protected liquidity. Accept manual equivalents in Portfolio.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance)

## Implementation plan

Capture strategic class weights, rebalance bands and location constraints for each account and the whole household. Separate protected cash from deployable cash. Protect near-term withdrawals and show the affected goal. Compare the default contribution-only approach with a bounded tactical illustration. Make VIX and drawdown independent opt-ins. Keep unknown tax costs visible and require cost basis, holding periods and explicit assumptions before showing estimated costs of any hypothetical sales.

## Acceptance

Start with a taxable account and a $500 deposit. No sales in the default comparison. Dollar changes plus residual cash equal $500, even if drift remains. Show local compare, reset and exit with zero writes. Keep a reserve intact at all index levels.
