# Sprint 0005 · Make household projections and account actions trustworthy

## Pyramid Index

- **L0** · Keep the household chart and summary consistent and show what actually persisted.
- **L1** · Resolve balances and pay schedules once, keep settings isolated, report backend errors, and let empty households restart.
- **L2** · [Projection checks](#projection-checks) · [Account checks](#account-checks) · [Release](#release) · [Results](#results)

## Implementation plan

### Projection checks

- Use the selected portfolio balances once, at their own returns. Keep replacement balances out of the summary. Show a clearly labeled asset projection when retirement eligibility is unresolved. Never imply that every account or home can fund retirement.
- Stop each job and employer match at its own horizon. Keep its savings growing. Test distinct schedules, zero years, and no return to Settings pay when the final job stops.
- Align opening points and month-end deposits across Income and Savings. Use effective annual appreciation for homes while preserving mortgage conventions.

### Account checks

- Exercise Settings across account, Demo and guest transitions. Keep edits during same-profile refreshes.
- Require server confirmation for admin reads and role changes. Handle errors and empty results, remove simulated provisioning, and test without modifying any real account.
- Let users with cleared selections restart. Verify that baseline plans actually appear after creation and handle an existing document with a recovery action.

### Release

Run unit and component tests, lint, type checking and the production build. Publish only to staging and smoke-test the hosted app. Exclude CI/CD, IAM, production and Phase 2 reconciliation. Keep Next Dollar paused.

## Results

The [Demo dashboard](evidence/SPRINT-0005/demo.png) starts with $1,250,000 in holdings and $400,000 in home equity. The Income plan retains its $150,000 opening for standalone experiments. With portfolios selected, the summary uses the chart’s actual point at the final paycheck and splits financial assets from equity. It shows current assets if that point lies beyond the 40-year chart. Standalone retirement income remains accessible. Account eligibility and withdrawals remain open reconciliation work.

The original Settings layout already keyed the application by profile. The form now also resets independently of that wrapper. It saves edited fields, preserves newer edits during an outstanding save, and lets untouched fields follow same-account refreshes. Quick Start now handles cleared selections during both entry and the creation transaction. An existing starter document leads to recovery, while a network failure allows a retry.

The Admin Console shows only returned records and verifies changed roles by reading the directory again. Removed simulated account creation, code generation and simulated redemption. Existing sign-in and license redemption calls remain available. Admin verification used mocked responses throughout.

### Local evidence

- 139 tests passed in 27 files. TypeScript, ESLint and the optimized Next.js build passed. Five offline PlannerPy snapshot tests also passed in the existing virtual environment.
- Chrome with disposable Auth and Firestore emulators verified that all three newly created plans were selected after clearing household choices. An unrelated age setting stayed at 44. Switching to Demo showed 38 and exiting restored 44.
- The Demo chart tooltip and summary both showed $17,424,152.46 in 2050. The original $402 retirement target still showed a $5 monthly gap. Guest mobile reload and signed-out Admin restrictions passed.
- No CI/CD, access policy, backend or production changes are part of this sprint.
