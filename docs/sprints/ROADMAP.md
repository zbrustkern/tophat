# From a first estimate to an investment decision

A new household can still start with pay alone. Every step below must work with a local example and show what additional information improves it.

| Sprint | User question | Proof before moving on |
|---|---|---|
| [0006](SPRINT-0006.md) | Am I on pace, and what mix do I hold? | Changing VIX leaves the deposit and growth benchmark unchanged. |
| [0007](SPRINT-0007.md) | Which income, deductions and assets count? | Replacing one earner preserves the other. An account and a payroll deposit each count once. |
| [0008](SPRINT-0008.md) | How would a contribution change my allocation? | Compare before and after within the same cash budget, wrapper and goal horizons. |
| [0009](SPRINT-0009.md) | Where could the next dollar help? | Eligibility, remaining room and marginal outcomes explain each proposal. |
| [0010](SPRINT-0010.md) | What would change if I adopted it? | One explicit acceptance creates one scheduled transfer. A rejected preview writes nothing. |
| [0011](SPRINT-0011.md) | Did the strategy improve outcomes? | Reproducible offline evidence precedes a strategy comparison lab. |

## Ownership and dependencies

Planning owns goals and timelines. The household layer resolves dated sources, transfers, available balances and restrictions. Next Dollar proposes destinations within confirmed cash capacity. Allocation compares mixes inside an account. The dashboard previews the same proposal through all three engines before a separate adoption action. A portfolio shortfall is never evidence of surplus cash.

Keep the standalone planners, the original forward and reverse retirement questions and the option to compare variants locally. No personal data migration or identity consolidation is needed for these interfaces. Revisit finance.notzeke.com after the product flows are verified.

## Release coordination

The PlannerPy deployment workflow and permissions remain a separate workstream. Before the next staging push, check PlannerPy’s deploy-functions.yml for Node 20+, google-github-actions/auth@v2, Gen2 IAM permissions and a passing functions/test_snapshots.py step. Coordinate deployment of the matching Firestore rules. Confirm backend rollout and snapshot parity on staging before promoting the coordinated changes. No production rollout is implied by sprint completion.
