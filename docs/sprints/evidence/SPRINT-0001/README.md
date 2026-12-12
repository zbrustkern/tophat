# Local verification · December 12, 2026

Covers [safe editing and College](../../SPRINT-0001.md), [saved scenarios](../../SPRINT-0002.md) and [retirement](../../SPRINT-0003.md). Branch `codex/standalone-planners` in Tophat and PlannerPy. No staging or production deployment.

## Browser evidence

[Starting point](starting-point.png) · [College comparison](comparison.png) · [College on mobile](mobile.png) · [Income on mobile](mobile-income.png) · [Savings target on mobile](mobile-savings.png)

The screenshots show synthetic data. The starting point is the first calculation in the revised app. Historical behavior is recorded in the [initial inventory](../../../widget-review.md).

- In Chrome, a guest used ages 8 and 18 with $0 initial balance and 0% growth. $100/month gave $12,000. $500/month gave $60,000. Reset restored $100. Reverse mode changed from $500 to $501 per month when the target rose by $120.
- Signed in to local Firebase Auth with a disposable account. Saved A, compared, reset, exited, chose New and saved B. Compared the stored A document including its timestamp before and after. It was identical.
- Firestore rules rejected a 201-character name on B. The $321 monthly field remained in the editor. Correcting the name and retrying worked. Saving an experiment from A created a third record carrying A’s ID as its source and left A unchanged.
- Opened a fixture with nested legacy details. Compared, reset and exited. The parent, child and plans list were unchanged and no settings or history appeared. Mounted-provider tests separately assert that the read and comparison paths never call write methods.
- Saved Wallet followed by Airline. The resulting profile contained all six category selections and both airline point values. Separate emulator rules checks rejected invalid types and a write to another account.
- Entered the sample profile from My Plans while signed in. College offered local comparison, settings were read-only, and the signed-in account’s plans and settings were unchanged. Browser network traffic outside loopback was blocked.
- Checked a 390-pixel viewport across the plan library, six editors, dashboard, Wallet, Airline and setup. Retested the affected layouts against the optimized bundle. Wide comparisons scroll within their table. The signed-in round trip for all six editors is also covered with mocked persistence in [route integration tests](../../../../src/__tests__/plannerRoutes.test.tsx).

## Automated checks

| Check | Result |
| --- | --- |
| `npm test` | 86 passing tests across 17 files |
| `./node_modules/.bin/tsc --noEmit --incremental false` | Passed |
| `npm run lint -- --no-cache` | No errors or warnings |
| `./node_modules/.bin/next build` with synthetic public Firebase values | Passed. All 17 static pages generated. The existing Google Fonts dependency required network access. |
| PlannerPy from functions, `venv/bin/python -m unittest test_snapshots -v` | Five offline tests passed. No live price or account queries. |
| `git diff --check` | Passed in both repositories |

The browser run used the development server on 127.0.0.1 with project ID `demo-tophat-local`, local Auth on 19099 and Firestore on 18080 with the repository rules. Only the development build on localhost or 127.0.0.1 with that exact project ID connects to these emulators. Use synthetic values for every public Firebase variable. Use a fresh emulator for each run.

## What still needs review

The [household boundary tests](../../../../src/__tests__/householdBoundary.test.ts) cover one filing-unit estimate, a shared account, observed pay, zero-interest debt and matched retirement projections. They use the repository’s simplified model. They do not certify tax accuracy. The preview still needs dated job substitutions, allocation of shared balances, eligibility rules, and explicit identification of matching transfers. Next Dollar remains paused. No live quote provider, scheduled cloud job, deployed rules, account migration or cross-domain sign-in was exercised. Development Chrome logged upstream Recharts defaultProps deprecation warnings. The build also reported stale Browserslist data.
