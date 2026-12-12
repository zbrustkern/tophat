# Sprint 0006 · Separate investment growth from allocation

## Pyramid Index

- **L0** · Compare actual wealth with a growth path and see allocation drift without trade instructions.
- **L1** · Isolate option research, value four asset classes once, bound targets and restore the month-end benchmark.
- **L2** · [Research](#research) · [Portfolio](#portfolio) · [Checks](#checks)

## Implementation plan

### Research

Decouple the scanner from all portfolio signals and cash. Use a user-specified hypothetical budget and ticker. Keep the existing fetch_option_chain contract. Use finite positive bids, an available underlying price, strictly out-of-the-money strikes and valid future expiries. Exclude missing or inconsistent data. Show quote limitations, no last-price substitution, annualized promises, orders or ranked recommendation. Clear previous results on changes and failures. Add mocked tests.

### Portfolio

Value cash, stocks, bonds and crypto across quotes, history, linked plans, dashboard and preview. Preserve flat and legacy inputs. Calculate a separate effective annual benchmark with end-of-month contributions, editable opening, elapsed time and rate. Show actual minus benchmark. Use explicit targets and allocate only remaining weight to automatic holdings. Reject impossible configurations. Protect reserves and cap speculative exposure across manual and automatic weights. Keep VIX optional, separate from VIXY and bounded. Keep deposits independent. Remove unsupported performance claims and instructions.

### Checks

Exercise demo at 15 and 35, empty tiers, fully and partially manual weights, flat inputs, invalid data, zero months, zero return, stale requests and missing bids. Run Vitest, TypeScript, lint and build. No real orders, account changes or deploys.

## Local results

- The $1.25M demo is $90,442.74 below a $1,340,442.74 benchmark. An optional VIX scenario at 35 shows $62,500 target cash and a $118,750 BTC target. The $2,000 monthly assumption remains unchanged.
- The illustrative speculative cap defaults to 10% of invested assets and is editable. VIX 20 is neutral. Each point higher lowers target cash by one percentage point and each point lower raises it. The shift stops at five percentage points and respects the cash floor. Automatic weights share the remainder equally subject to the cap. The absent cash target defaults to the current cash share. These illustrative defaults have no strategy performance claim.
- Flat balances, observed snapshots and reconstructed prices retain their distinct meanings. Explicit bond and crypto types work in Tophat and the local PlannerPy snapshot handler. Existing user holdings keep their saved classifications. Crypto quote symbols without a pair assume USD.
- The separate options research view excludes invalid and in-the-money quotes. Bid data may still be delayed. No authenticated quote feeds, real accounts or deployments were used.
- Integrated verification with 0007 passed 255 Vitest cases, TypeScript, lint, a production build and six offline PlannerPy tests. Chrome checked the Demo portfolio, Budget and Dashboard at 320, 390, 768 and 1440 pixels. An isolated scanner fixture also passed keyboard, enlarged text and layout checks.
