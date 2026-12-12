# Sprint 0004 · Start with pay and refine the household

Implemented on the feature branch · December 12, 2026

[Quick start](evidence/SPRINT-0004/quick-start.png) · [Dashboard](evidence/SPRINT-0004/household.png) · [Phone input](evidence/SPRINT-0004/start-mobile.png) · [Phone dashboard](evidence/SPRINT-0004/guest-mobile.png)

## First visit

Open My Plans or Dashboard with an empty household. Enter annual or monthly gross pay. Move the savings slider to see the projected balance, initial gross monthly retirement income and the effect of saving up to two percentage points more. The example disappears on entry. Zero is a valid pay estimate. Without a spending estimate the dashboard leaves remaining cash unknown.

Choose retirement income, an emergency fund or a home deposit if useful. An unpriced priority gives the user a next step. A priced priority creates an editable Savings goal. The existing standalone planners and longer setup remain accessible.

Quick start proposes level pay and 10% pre-tax saving. It copies editable ages, annual growth, withdrawal and illustrative flat payroll tax assumptions from Settings. It displays future dollars before inflation. Retirement targets are monthly gross amounts stored in the existing annual field. The reserve and deposit start at zero with 0% growth over one and five years respectively.

## How detail replaces estimates

| User action | Effect on the household |
| --- | --- |
| Preview as a guest | Keep the inputs in session storage for this tab. Edit or clear them from Dashboard. Individual editors allow exploration. Only Edit estimates changes the guest preview. |
| Sign in to an empty account | Choose whether to review the tab’s estimates. Creating the dashboard explicitly saves ordinary editable baseline plans in one transaction. An existing destination or a profile change during preflight aborts creation. |
| Save a job from the estimate | Start with the original inputs in a separate draft. The new job remains outside the household until selected. Including a job replaces the whole pay estimate. Other jobs can then be included. Switching back leaves the job records intact. |
| Add bills | Each item consumes the remaining spending estimate. Once detailed bills exceed the estimate, the higher detailed total wins. Manual take-home remains independent of modeled payroll. |
| Compare a retirement goal | Show the additional deposit only for one explicitly paired income and goal with compatible level schedules, matching assumptions and no competing accounts. Changing jobs suppresses that comparison. Goals do not cause cash transfers. |
| Add more plans | Dashboard lists eligible saved plans and names the action that will include or replace a source. Scenarios stay outside. Settings still supports explicit selections. |

See the [starting inputs](../../src/lib/startingPoint.ts), [creation transaction](../../src/lib/firebase/createStartingPlans.ts), [dashboard handoffs](../../src/lib/dashboardPlans.ts) and [selection rules](../../src/lib/householdSelection.ts).

## Standalone checks

- Budget accepts observed monthly pay and bills directly, distinguishes missing income from zero, and flags possible duplicate bills or payroll savings.
- House compares payoff, interest, extra principal and refinance payments against the current loan. A proposed refinance leaves the household mortgage unchanged.
- Portfolio preserves manual price edits during refresh, distinguishes reconstructed history from observations, and skips incomplete historical dates. The options scanner clears stale results on failure or a ticker change.
- Wallet supports custom cards and counts a card fee once across spending categories. Airline Status can use independent spending or a saved wallet. It compares whole-category shifts under the app’s configured rules and reports shortfalls and incremental fees.

## Verification

- 111 tests in 22 files passed. Lint, TypeScript, the production build with synthetic Firebase settings and whitespace checks passed.
- Local Chrome with Auth and Firestore emulators verified a pay-only guest preview, clear and reload, phone width, explicit sign-in review, zero plan documents before confirmation, and three baseline documents afterward. No production data was used.
- With $120,000 pay, age 55 to 65, 10% saving, 4% withdrawals, zero opening balance, tax and growth, the estimate showed $400/month and a $402 goal showed a $5/month saving gap. An unpriced home priority opened a five-year draft.
- A $250 bill reduced the unitemized portion of $4,000 to $3,750. Cash after spending stayed $5,000/month after reload. A new job opened with $120,000, was edited to $84,000, and left the preview unchanged until inclusion. The dashboard then showed $7,000 gross monthly pay and dropped the old gap. Reverting restored the comparison.
- Separate Airline and Wallet spending survived save and reopen against the emulator. Portfolio failure paths used fixtures. Live quotes and current rewards program terms were outside this check.

## Next review

Test a two-earner household replacing estimates in stages. Choose how to map a partial replacement, confirm a recurring transfer, allocate one account across goals, and explain the source of a number. Today a job replaces the entire estimate, and the asset projection excludes spending from accounts. [Reconciliation](../household-reconciliation.md) describes the remaining requirements before enabling Next Dollar. Hosting, identity migration and production deployment remain separate.
