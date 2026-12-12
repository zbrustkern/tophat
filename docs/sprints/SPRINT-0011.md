# Sprint 0011 · Validate long-term strategy outcomes

## Pyramid Index

- **L0** · Find out whether the tactical rule adds value after costs.
- **L1** · Start with an offline Python comparison using timestamped, documented historical data. Review the results before deciding whether to build a comparison view.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance)

## Implementation plan

Compare buy and hold, contributions, bands, value averaging and tactical variants with identical dated external funding. Cover dividends, cash and Treasury yields, fees, turnover, spreads, tax assumptions and inflation. Use signals available at decision time and later execution prices. Separate training and unseen periods. Report missing inputs, stress periods and sensitivity to thresholds.

## Acceptance

Verify hand-calculated fixtures, identical cash budgets and no future information. Report time-weighted and investor returns, drawdowns, recovery time, liquidity and goal misses. Show unfavorable results and distinguish reconstructed holdings from actual performance.

## Research gate after staging

Run the offline Python study and review results before deciding on any UI. Record data sources, retrieval timestamps, checksums and adjustments for dividend-inclusive returns, cash and T-bill yields, Treasury returns, inflation and VIX. Freeze the in-sample and out-of-sample date ranges and parameters before testing. A signal observed at t can first affect execution at t+1.

Compare the same dated deposits and withdrawals across buy and hold, periodic fixed weights, Sprint 0008 contribution-only bands, value averaging, legacy VIX cash targets (5–40%) and bounded VIX/drawdown (±5 percentage points around VIX 20). Match current policy code against fixtures. Fund any value-averaging shortfall from available cash only and report unmet amounts.

Publish the full results including CAGR drag, drawdowns, recovery time and sequence risk near retirement. Show costs, turnover, liquidity and unfunded withdrawals alongside returns for each period. Report where a strategy loses and where the available data cannot support a conclusion.
