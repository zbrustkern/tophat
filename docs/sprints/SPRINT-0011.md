# Sprint 0011 · Validate long-term strategy outcomes

## Pyramid Index

- **L0** · Find out whether the tactical rule adds value after costs.
- **L1** · Start with an offline Python comparison using timestamped, documented historical data. Review the results before deciding whether to build a comparison view.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance) · [Study results](../../research/strategy/README.md)

## Implementation plan

Compare buy and hold, contributions, bands, value averaging and tactical variants with identical dated external funding. Cover dividends, cash and Treasury yields, fees, turnover, spreads, tax assumptions and inflation. Use signals available at decision time and later execution prices. Separate training and unseen periods. Report missing inputs, stress periods and sensitivity to thresholds.

## Acceptance

Verify hand-calculated fixtures, identical cash budgets and no future information. Report time-weighted and investor returns, drawdowns, recovery time, liquidity and goal misses. Show unfavorable results and distinguish reconstructed holdings from actual performance.

## Research gate after staging

Run the offline Python study and review results before deciding on any UI. Record data sources, retrieval timestamps, checksums and adjustments for dividend-inclusive returns, cash and T-bill yields, Treasury returns, inflation and VIX. Freeze the in-sample and out-of-sample date ranges and parameters before testing. A signal observed at t can first affect execution at t+1.

Compare the same dated deposits and withdrawals across buy and hold, periodic fixed weights, Sprint 0008 contribution-only bands, value averaging, legacy VIX cash targets (5–40%) and bounded VIX/drawdown (±5 percentage points around VIX 20). Match current policy code against fixtures. Fund any value-averaging shortfall from available cash only and report unmet amounts.

Publish the full results including CAGR drag, drawdowns, recovery time and sequence risk near retirement. Show costs, turnover, liquidity and unfunded withdrawals alongside returns for each period. Report where a strategy loses and where the available data cannot support a conclusion.

## Results · December 12, 2026

[Full study and reproducibility guide](../../research/strategy/README.md) · [Outcomes](../../research/strategy/results/outcomes.csv) · [Retirement windows](../../research/strategy/results/retirement.csv)

The 2015–2025 holdout placed ordinary contribution bands at $544,582 and bounded VIX/drawdown at $536,621 on identical $232,000 external funding. The overlay gave up $7,961 and reduced the worst month-end decline by 0.40 percentage points. It held 39 full deposits in cash versus 10. Neither deposit-only rule changed outcomes during withdrawal-only periods. Keep the overlay optional, and defer a strategy interface. No product defaults changed.

Verified 276 months, 288 accumulation runs, 84 retirement runs, 24 Python tests and 20,120 exact TypeScript comparisons. Offline replay and rebuilding the pinned inputs from the raw cache matched byte for byte. All 518 app tests, type checking and lint passed.
