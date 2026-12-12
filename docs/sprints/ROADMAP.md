# From a first estimate to an investment decision

**December 12, 2026** · The planning loop and Sprint 0012 design changes are on [staging](https://planner-cac2a.web.app). Sprint 0011 research is complete. [Human acceptance checks](SPRINT-0012.md#design-verification--december-12) remain before release.

A new household can still start with pay alone. Every step below must work with a local example and show what additional information improves it.

| Sprint | User question | Proof before moving on |
|---|---|---|
| [0006](SPRINT-0006.md) | Am I on pace, and what mix do I hold? | Changing VIX leaves the deposit and growth benchmark unchanged. |
| [0007](SPRINT-0007.md) | Which income, deductions and assets count? | Replacing one earner preserves the other. An account and a payroll deposit each count once. |
| [0008](SPRINT-0008.md) | How would a contribution change my allocation? | Compare before and after within the same cash budget, wrapper and goal horizons. |
| [0009](SPRINT-0009.md) | Where could the next dollar help? | Eligibility, remaining room and marginal outcomes explain each proposal. |
| [0010](SPRINT-0010.md) | What would change if I adopted it? | One explicit acceptance creates one scheduled transfer. A rejected preview writes nothing. |
| [0011](SPRINT-0011.md) | Did the strategy improve outcomes? | Review the six-strategy offline study and decide whether a comparison UI would help. |
| [0012](SPRINT-0012.md) | What does this change cost now, and what does it buy later? | A first-time user can explain both amounts and reset the original on a phone. |

## Ownership and dependencies

Planning owns goals and timelines. The household layer resolves dated sources, transfers, available balances and restrictions. Next Dollar proposes destinations within confirmed cash capacity. Allocation compares mixes inside an account. The dashboard previews the same proposal through all three engines before a separate adoption action. A portfolio shortfall is never evidence of surplus cash.

Keep the standalone planners, the original forward and reverse retirement questions and the option to compare variants locally. No personal data migration or identity consolidation is needed for these interfaces. Revisit finance.notzeke.com after the product flows are verified.

## Product decisions and open questions

- **[Retirement across accounts](../household-reconciliation.md#retirement-across-accounts).** The dashboard estimates retirement income for a single paycheck without selected portfolios. With multiple earners or portfolios it shows the asset milestone. Keep that fallback until the household can explicitly identify eligible account shares, resolve overlap with Income opening balances, map every ongoing employee contribution and employer match independently, and choose a draw date. Missing payroll destinations keep the milestone in place. Test a shared home and retirement account after a confirmed withdrawal. Never turn the entire net worth into retirement income.
- **Planning assumptions.** Before wider release, review the simplified tax engine’s 2025 assumptions, user-supplied annual room, 12-month election horizon and unmodeled withdrawal costs. Make limitations visible where they change the decision. Distinguish observed balances from scheduled projections.
- **Investment evidence.** The [Sprint 0011 results](../../research/strategy/README.md) support keeping ordinary contribution bands as the comparison baseline and the tactical overlay optional. Defer the strategy UI. If revisiting the overlay, pre-register a separate offline comparison that can deploy accumulated reserves above protected cash during drawdowns. Preserve liquidity floors, dated withdrawals and identical external budgets. Continue applying the [design system](../design-system.md) as changes land.

## Release coordination

**Current staging** · [Tophat 3d1ce82](https://github.com/zbrustkern/tophat/actions/runs/49019534455) passed the frontend deployment and [staging checks](SPRINT-0012.md#staging-verification). The strategy study runs offline. No change to PlannerPy or Firestore rules was required. Before promotion, complete the independent usability and device checks, then repeat the synthetic release checks against the exact release candidate.

**Earlier staging checkpoint** · [Tophat a85718a](https://github.com/zbrustkern/tophat/actions/runs/49015678907) and [PlannerPy 9082c54](https://github.com/zbrustkern/plannerpy/actions/runs/49015667537) passed deployment. All 13 functions were active. Live Firestore rules matched both repositories. The checkpoint included 518 frontend tests, seven backend tests, type checking, lint, build and emulator checks.

Repeat on staging with synthetic data before promotion. Check Demo Portfolio’s $500 comparison and Next Dollar review for zero writes. Sign in with an isolated fixture and verify pre-tax payroll, a bank-funded taxable deposit and a one-time withdrawal through review, adopt, reload, reverse and reload. Confirm unchanged source plans and the snapshot contents. Verify the single-income retirement card returns from $402 to $400 monthly on reversal. Remove the fixture.

**Before main** · Prepare production-specific keyless deployment access and automatic rules publication with an explicit release review. Production currently uses a service-account secret and skips rules publication. Recommend PlannerPy as the single rules publisher. Keep Tophat’s emulator copy synchronized with an automated parity check or consume the same versioned rules artifact. Check production rules for drift, rehearse rollback and verify the previous and new clients against the proposed rules. Update the checkout, setup-node and Google auth actions flagged by the staging runner. Production promotion is a separate decision.

**License redemption before production** · PlannerPy’s `redeem_license_code` currently grants paid access for some hardcoded promo patterns even when no issued license exists. Remove the production fallback or explicitly isolate it to test environments. Verify unknown, unauthorized and previously redeemed codes cannot change entitlements, and a valid issued code is usable only once, including concurrent attempts.

**After the finance release** · Revisit the existing NotZeke account pilot and Tophat’s separate `codex/notzeke-account` branch. A pilot enrollment link does not establish shared sign-in. Rehearse verified UID mapping, scoped finance permissions, sign-out, history and link parity, and rollback on staging before moving finance.notzeke.com or consolidating Firebase projects. Keep cross-app agent access explicit and revocable.
