# What should count in Tophat?

**Proposed architecture for review · December 12, 2026**
Companion to [Sprint 0001](sprints/SPRINT-0001.md) and the [widget inventory](widget-review.md). This document describes the target behavior. The [selection rules](sprints/SPRINT-0002.md) and [quick start and progressive refinement](sprints/SPRINT-0004.md) describe the current preview. Existing cloud data was untouched.

## Product decision

**Keep both retirement questions. Retire the practice of treating both answers as independent household activity.** In a unified view I would show one Retirement result per selected retirement goal with two independent ways to explore it.

| Entry point | Usable on its own | When connected |
| --- | --- | --- |
| **Income** · What will my current saving produce? | Enter salary, deposits, starting balance and assumptions. Try a raise or a different savings rate. | Supplies proposed pay and contribution schedules. A confirmed payroll contribution can fund an existing goal. Projected balances are comparisons against the household projection. |
| **Savings** · What must I save to meet my goal? | Enter desired retirement income or a dated amount. Solve from a manual balance. | Supplies a target and a calculated requirement. Show how much is already covered and the remaining gap. Keep other goals like a down payment separate. |
| **Retirement** · Am I on track? | Either entry point can answer its own question with no other plan. | One selected target, eligible funding, projected income and remaining gap. The household uses the same retirement math as the two editors. No third target inferred from spending when the user has defined one. |

I would keep both URLs and stored plan types. Evolve Savings into **Goals** if the broader purpose tests well. A later single Retirement screen could have “Start with what I save” and “Start with what I want” modes. Decide navigation after testing the two workflows. We can eliminate duplicated calculations and household entries before changing any labels.

### What the user should see

Take the [ten-year example](sprints/SPRINT-0001.md#a-hand-checkable-pair). With $120,000 annual pay, no growth, taxes, match or starting balance, and a 4% illustrative withdrawal assumption, the user saves $1,000/month. Budget lists this same deposit and the account also shows it.

| Retirement · one goal | Current plan | Try a higher target | Adopt the extra deposit |
| --- | ---: | ---: | ---: |
| Desired monthly retirement income | $400 | $402 | $402 |
| Projected monthly retirement income | $400 | $400 | $402 |
| Required monthly saving | $1,000 | $1,005 | $1,005 |
| Monthly saving counted | $1,000 | $1,000 | $1,005 |
| Additional monthly saving needed | $0 | $5 | $0 |
| Monthly pay remaining before bills | $9,000 | $9,000 | $8,995 |

The middle column is a preview. Adopting **only the target** changes the baseline goal and leaves the $5 gap. Adopting **the contribution change** replaces the existing $1,000 schedule with $1,005 from the chosen date. If the user chooses a separate $5 transfer instead, the two distinct deposits also sum to $1,005. Neither operation executes a bank transaction.

Opening “Why this number?” on the contribution should show “$1,000 from Paycheck A → Retirement account. Already deducted from take-home pay. Also shown in Budget. Required by goal $1,005. Unfunded $5.” Offer **Use this source**, **These are separate**, **Split the amount**, or **Leave unresolved** when applicable. Show the before/after difference and support undo.

## Where the current code collides

I ran the current calculation hooks at `7a70819` with synthetic plans in memory. These observations are local and rounded for display. The two-year case below deliberately differs from the ten-year acceptance example to exercise growth.

| Reproduction | Observed behavior | Required behavior |
| --- | --- | --- |
| $120,000 salary, 10% pretax saving, no taxes, match, raises or escalation, zero opening balance, 10% annual growth, two year-end deposits. Add a pretax retirement goal of $1,008/year at 4% withdrawal. Both calculations reach $25,200. | The [Budget calculation](../src/hooks/useBudgetCalculations.ts) adds the $12,000 solve to the $12,000 payroll saving. The dashboard rate becomes **20%**. The [master calculation](../src/hooks/useMasterCalculations.ts) separately chooses **$86,400/year** as its target from 80% of take-home. | Show **10%** employee saving, $1,008/year target and zero additional required. The goal does not generate a transfer. |
| Same goal with legacy missing tax treatment. | The editor displays pretax by default. Annual Budget surplus falls to **$96,000** while the trajectory shows **$108,000**. | Both show $108,000 before bills. Resolve missing metadata once. |
| Save a 12% alternative to that same job with no explicit selection, no settings income and no global Budget fallback. Then select both IDs. | Gross income moves from **$120,000 to $0**, then **$240,000**. | Keep $120,000. A comparison only replaces the contribution rate in its own scenario. A real second job can add even for the same person. |
| Link one $100,000 portfolio to two already-funded goals, 10% growth and no new deposits. | Current assets stay $100,000. First projected value goes from **$110,000 to $220,000**. | Project the account once to $110,000. A goal can use only its assigned share. |
| Enter the same $100,000 manually in Income and Savings with no portfolio. | Current assets rise from $100,000 to $200,000 while first projected assets fall from $122,000 to $110,000. The existing payroll deposit disappears from the projection. | When identified as the same account, show $100,000 today and $122,000 after growth and the $12,000 deposit. Equal amounts alone cannot establish that identity. |
| Enter the identical all-in monthly housing cost in House and Budget. | About $884.19 becomes $1,768.37 using unrounded amounts. | Count the same obligation once. A separate repair bill still adds. |

The original dashboard selected plans independently in Budget, Settings and Next Dollar. The current dashboard passes reconciled sources and the Budget cash flow to [Next Dollar](../src/lib/nextDollarContext.ts).

## Which source should win?

**Choose the source for an individual amount, period and purpose.** Choosing an entire widget as authoritative loses information. An employer can supply pay, a bank can supply the account balance, and a goal can supply the target for that same money.

| Overlap | Resolution for the household |
| --- | --- |
| Settings income, manual Budget pay and Income plan | For each job and period, use the household's selected source. A linked paycheck replaces the matching manual estimate. Preserve a second job, side income or another earner. A household total cannot be added to its component salaries. Ask what it covers before replacing it. |
| Gross pay, take-home and payroll saving | For a paycheck use either net pay already received or calculate net from gross and deductions. If net is used, show payroll deductions for attribution only. Deduct a separate bank transfer once. Employer match increases the receiving account without reducing take-home. |
| Retirement income goal, withdrawal projection and estimated spending | A confirmed goal sets the desired amount. The projection reports what can be delivered. Budget can suggest a target when none exists. Label the estimate and require adoption. Keep distinct beneficiaries or periods separate. Never add alternative targets for the same need. |
| Savings, College, Budget, payroll and Portfolio all mention a deposit | Give one confirmed transfer one identity, source, destination and schedule. References reuse it. A required amount never creates a deposit. Project contributions only for their scheduled periods. Two genuine transfers of the same amount still count twice. |
| Portfolio, manual planner balances and historical snapshots | Once linked, the selected account valuation replaces the covered manual balance at the agreed date. Preserve unlinked accounts. Use a historical observation for its date only. An opening balance already includes prior deposits. Project forward from that boundary once. |
| One account funds multiple goals | Count its entire value once in wealth. Assign explicit amounts or shares to simultaneous goals. $60,000 plus $40,000 can divide $100,000. Two $80,000 claims leave $60,000 overcommitted. Block a fully funded verdict until resolved. Separate what-ifs may each explore the full account. |
| House, debt entry, Budget and purchase goal | Match by property, loan and covered components. A verified all-in payment replaces the same principal, interest, tax and insurance rows. Preserve maintenance if excluded. Net worth uses property less debt once, including negative equity. A purchase or refinance scenario takes effect only when adopted. |
| Wallet, Airline, Budget and card payments | Categorized purchase spending belongs in expenses once. Card payoffs settle those purchases. Reward and status estimates describe trade-offs. Recognize an actual fee, credit or separate debt service once when applicable. |
| Wizard, demo, saved alternative, household | Setup creates drafts with source references and stable IDs on retry. Demo, comparisons and unadopted alternatives do not enter the household. Saving, renaming, reopening or deleting an unselected alternative leaves totals unchanged. |

### A partial replacement is the hard case

Suppose the user started with $200,000 in Settings, explicitly split into Job A at $120,000 and Job B at $80,000. Only A gets a detailed Income plan. In a local check with both settings entries and just A selected, Budget included $120,000 for the household. The all-or-nothing fallback dropped B.

With both jobs confirmed for the household, a raise for A to $132,000 effective July 1 should produce $60,000 + $66,000 + $80,000 = **$206,000** for the year. A preview leaves the $200,000 baseline intact. With only an undivided $200,000 estimate, ask which part A replaces. Do not infer the other $80,000 from subtraction. Keep the original estimate labeled as such until the user decides.

For legacy records, preserve and display the prior selection first. Treat a single ID and a matching one-element array as the same selection. If the two explicitly disagree, show the conflict rather than combining them. Once the user confirms a selection, that decision supersedes both legacy representations. If a selected source is later removed, offer to restore the retained manual estimate or link another source.

### How replacement works

1. **Identify the same thing.** Use a stable job, account, transfer, loan or goal ID plus owner, dates and coverage. A plan ID identifies a saved calculation. Names, payor labels and matching dollar amounts can suggest a link but cannot authorize one.
2. **Choose the view.** Separate historical activity, current commitments and proposed scenarios. For history, a confirmed observation supersedes the corresponding estimate for the covered period only. A partial month keeps the remaining scheduled activity distinct. A future assumption cannot rewrite the past.
3. **Apply only the covered replacement.** Within a scenario a deliberate override replaces the selected baseline value over the chosen interval. Outside it the baseline stands. For example, a July rate change leaves January–June intact. Track both sources and the reason. Preserve the original local inputs.
4. **Respect uncertainty.** A selected zero is a real value. An explicit empty selection means none. Missing, stale, deleted or conflicting sources require review. Keep a dated last-known figure visibly provisional where useful. Never silently switch to a default salary or an unrelated plan. Withhold affected totals or mark a confirmed subtotal incomplete. Block dependent recommendations while keeping unrelated widgets available.
5. **Reconcile the result.** Cash left equals net pay plus other cash receipts less bills and transfers still payable from that cash. A transfer between owned accounts moves money without creating wealth. Project each account once. Allocate eligible assets and contributions to goals, then solve the residual gap. At nonzero returns or irregular timing, solve against the actual dated schedule instead of subtracting two unrelated monthly averages.

## When individual amounts cannot be added

These four rules qualify the replacement rules above. Test each against synthetic inputs before a combined view can rely on it.

- **Joint calculations.** Resolve included earnings and deductions by filing unit and period first, then calculate the modeled tax once. Allocate it back only for display. The repository's simplified 2025 fixture for $120,000 and $80,000, MarriedJointly, TX and two dependents gives $19,000 combined versus $4,000 if run separately. This tests the software model only. Keep actual withholding distinct from estimated liability.
- **Job changes.** Track underlying identity separately from membership and substitution. Startup B can replace Job A from July even though the jobs have different IDs. Consulting can add alongside either. Store the replaced IDs and dates, flag conflicting substitutions, and leave the baseline intact during preview.
- **Observed take-home.** A proposed pretax increase needs a new projection from gross or an explicit estimate of the change. In a synthetic flat 24% marginal model, another $500 pretax changes $7,000 net to $6,620. Without enough inputs, show the effect as unknown. Never alter the observed paycheck. A newer observation covering that change retires the estimate.
- **Shared assets.** Project once per account or independently identified sub-balance with its own return and tax treatment. Each goal can model alternatives privately. Check eligibility and available proceeds before allocating an asset to a goal. Surface unknown restrictions. Apply a dated withdrawal once and reduce the amount available for later milestones. Two internal transfers redistribute household assets without increasing household wealth.

## Smallest architecture that supports this

Keep local calculator inputs and optional source references together. A snapshot preserves the resolved values, effective date and assumptions for reproducible comparisons. Refreshing a linked source is an explicit choice for a frozen baseline. A standalone calculation can always use a manual amount.

At the household boundary, one shared function resolves the chosen sources and returns included amounts, excluded duplicates with reasons, unresolved items and coverage. Pass the same result to cash flow, wealth, goal progress and eventually recommendations. The household projects from selected accounts and flows. A sum of independently projected widget balances cannot serve this purpose.

| Minimal information | Purpose |
| --- | --- |
| Source plan, field and revision | Trace an amount back to its origin and explain changes. |
| Stable underlying ID, owner and covered components | Establish which records describe the same thing and which are separate. |
| Kind, amount, currency, cadence, effective dates and tax basis | Distinguish a stock from a flow, a target from a commitment, and monthly from annual amounts. |
| Household or scenario, chosen source, replaces or references, allocation | Express what changes, where it applies and how to undo it. |
| Resolution status and reason | Explain inclusion, exclusion, stale data or a decision still required. |

This is a proposed handoff between modules. Start with plain typed examples and one pure resolver when the first integration needs it. There is no need for a new service, universal form or database migration in Sprint 0001.

## Revised delivery order

1. **College comparison now.** Keep the existing limited sprint. Make planned, required and hypothetical deposits separately identifiable. Prove compare/reset has no household effect.
2. **Before saving alternatives.** Add a selection test with one existing plan and one alternative. Exclude alternatives before any single-plan fallback, aggregation, goal link, recommendation or setup count. Preserve known legacy membership, map singular and array selections once and surface conflicting choices. Test reorder, delete, unlink, retry and undo. No automatic write-back.
3. **Retirement in two passes.** Restore Income's standalone projection, then Savings' inverse solve using the same dated primitives. Prove both directions independently. Then replay the $400 → $402 example against an in-memory household with the same contribution shown in three places. Replace the competing dashboard retirement calculation after parity review.
4. **Other tools one by one.** Every widget gets a standalone demo and one overlap check from the table before sign-off. Use fixtures for neighbors still awaiting repair. Keep the dashboard UI discussion after independent sign-off.
5. **Before relying on a unified view.** Replay a two-earner household, two jobs for one earner, a midyear raise, one salary alternative, a shared account, a manual mortgage and two competing goals. Reorder the inputs. Identical economic activity must yield identical cash, wealth and gaps. Compare current and proposed totals on copies, explain every difference and obtain user decisions on uncertain mappings before switching.
6. **Then recommendations and shared identity.** Require verified monthly surplus, remaining goal gaps, priority, eligibility and source dates. In the $402 example suggest at most the uncovered $5 for that goal, subject to available cash. A suggestion creates no transfer. Keep shared sign-in separate from permission to see or change financial plans.

**Proposal for Antigravity** — Challenge whether these decisions hold when two real transactions happen to match, two scenarios share the same job, a household aggregate is only partly replaced, or a linked account disappears. Find an example where these rules would still double count or drop money.

## Implementation through Sprint 0010

The [current roadmap](sprints/ROADMAP.md) supersedes the earlier delivery sequence. Use the [sprint results](sprints/SPRINT-0007.md#local-results) to distinguish the implemented cases from the long-term design above.

- Income plan IDs identify sources. Dashboard decisions stored with the selected IDs specify additional income, a whole replacement or a partial annual amount. Changes to the timeline still require a dated schedule.
- Employee payroll references connect Budget rows to the modeled employee deduction. They do not identify a destination account or match. Budget does not infer identity from equal amounts.
- Household account shares live in settings. Selected goals divide unreserved principal, with any residual left unassigned. A designated Cash Reserve counts its protected principal toward eligible emergency goals and stays unavailable for other uses. The household uses the account growth assumption on existing principal and the goal assumption on hypothetical future deposits. A linked account missing from the household cannot silently fall back to manual funding.
- [Next Dollar](sprints/SPRINT-0009.md#local-results) previews a locally confirmed priority list. Verified current pay and spending determine cash capacity. The preview subtracts existing payroll from employee room, uses confirmed monthly funding to compute gaps and reports employer match separately. Proposed account deposits reuse Portfolio’s contribution-only projection. Previewing leaves saved plans and household totals unchanged.

- [Adoption and reversal](sprints/SPRINT-0010.md#local-results) use versioned household records. The current budget, household timeline and linked goals read these records together. A proposed goal does not create a withdrawal. Only a confirmed dated draw reduces future account principal.

## Retirement across accounts

**Decision for the next planning increment.** Keep the dollar income estimate for one Income plan with no selected Portfolio. For other households, keep the financial asset milestone and explain which facts would unlock an income figure. The [current preview](../src/lib/dashboardPlans.ts) uses the dated projection for eligible single-paycheck cases. The [household calculation](../src/hooks/useMasterCalculations.ts) currently drops every Income opening balance as soon as any Portfolio is present. That prevents one overlap but can omit an unrelated account. An asset milestone alone cannot distinguish these cases.

### When a household income estimate is justified

1. Pick one first-withdrawal month, withdrawal rate and dollar basis. A job's last paycheck stops its own deposits. It does not set the household draw date. Keep the two independent planner questions and compare their outputs only with matching dates and assumptions.
2. Map each Income opening balance to its underlying account or explicitly confirm it as separate. Use the portfolio valuation for a mapped balance and count a separate one once. An opening balance mapping gives no information about future deposits.
3. **Require explicit payroll destinations before combining Income with Portfolio.** For every contributing job and effective period, map employee deposits and employer match independently to selected accounts or to confirmed, distinct outside balances. For a split, cover the full amount exactly once. Use a stable transfer ID and dates to recognize the same deposit in the paycheck and receiving account. Never infer a destination from a matching amount, account name or opening balance. Count the employee deduction once in pay and credit each transfer once in assets. Employer match adds assets without reducing take-home pay. If either nonzero leg is unmapped, ambiguous or partially assigned, keep the financial asset milestone, identify the affected job and missing destination, and withhold the combined retirement income and gap.
4. Reuse the [monthly timeline](../src/lib/calculations/householdTimeline.ts) and [goal claims](../src/lib/goalFunding.ts). Use the account's return and actual dated events. Protect cash floors, exclude home equity and ineligible accounts, and count only available retirement shares. Count an outside retirement balance only when its separate identity is confirmed. Never add the goal balance to the account that backs it.
5. Apply the agreed annual draw rate to the eligible balance at that date and divide by 12 for **initial gross monthly income**. Show contributions by account, omitted amounts and reasons. Leave after-tax income unavailable until withdrawal ordering, account treatment and household taxes are modeled. Leave the income estimate unavailable for unresolved overlap, invalid allocations or a date outside the timeline. A savings target alone never schedules a transfer.

### Examples to test before changing the dashboard

- At 0% growth, $100,000 shared 60% retirement and 40% home funds $60,000 of retirement. With no confirmed withdrawal, a $30,000 home target changes nothing. A confirmed unassigned $30,000 withdrawal leaves $70,000. Under today's proportional claim reduction, $42,000 remains for retirement and $28,000 for home. At a 4% illustration that means $140/month gross from this account, down from $200. A future explicitly home-only draw would leave $60,000 and $10,000. Never infer that instruction from a goal name.
- At 0% growth, an employee deposit of $1,000 and a $250 employer match each month add $15,000 over 12 months, even if Portfolio also records the same incoming transfers. Only the $1,000 employee portion affects pay before tax adjustments. Clear the match destination while retaining the employee and opening mappings. The headline must fall back to the milestone. Restore the match and clear the employee destination, then require the same fallback. Confirming a separate outside destination restores the estimate without counting a second copy.
- Two earners stop in different years. An opening amount mapped to a portfolio contributes zero extra wealth. A confirmed independent amount continues growing after that earner stops. Switching a transfer from an outside stream to an eligible account must preserve the household total under identical returns.
- Preserve the single-plan $400 → $402 → $400 case on adoption and reversal. Keep each standalone scenario untouched. A separate check of withdrawal sustainability would need a spending policy after deposits cease, since the contribution overlay makes no trades then.
