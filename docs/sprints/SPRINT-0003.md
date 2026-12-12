# Sprint 0003 · Ask both retirement questions

Implementation complete on the feature branch · December 12, 2026 · [Verification](evidence/SPRINT-0001/README.md)

## Independent exercises

Set local assumptions in each editor. Use $120,000 annual pay for Income, ten years until retirement, no starting balance, return, payroll or withdrawal tax, raises, match or automatic increases, and 4% annual withdrawals.

| Start in | Change | Expected comparison |
| --- | --- | --- |
| Income | 10% to 12% of pay | Monthly saving rises by $200, take-home falls by $200 and retirement balance rises from $120,000 to $144,000. Initial gross monthly retirement income rises from $400 to $480. |
| Savings | $400 to $402 of monthly retirement income | Required balance rises from $120,000 to $120,600. The required level deposit rises from $1,000 to $1,005 a month. Enter $1,000 planned to see a $5 gap. |
| Income | Use $12,060 of fixed annual saving | The same 120 deposits produce $402 a month. |
| Savings | Switch to a dated amount | A $10,000 gap at zero growth over five years requires $2,000 a year. The opening point contains no deposit. |

## Implementation and limits

Both routes retain the existing stored plan types. Desired retirement income remains annual in storage even when entered monthly. The [projection functions](../../src/lib/calculations/retirement.ts) share [month-end math](../../src/lib/math/schedule.ts), including zero growth and effective annual rates. Compare, reset, exit and explicit variant save use local editor state. During a test the starting assumptions stay fixed. Saved retirement variants can inherit household settings or links again on reopen. College captures its resolved comparison assumptions when saving a separate scenario.

The inverse answer assumes level contributions. Varying raises, employer match and automatic increases change the forward schedule. This release compares the two directions under matched assumptions. A future solver can calculate the extra amount needed on top of an uneven schedule. A combined Retirement screen remains a later product decision.

## Next checkpoint

Review the original two questions alongside College. Then verify the individual House, Portfolio, Budget, Wallet and Airline workflows, especially reconstructed history, price failures, partial income sources, custom cards and tier assumptions. Decide on the unified view after that review.
