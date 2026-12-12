# Does the tactical cash rule help?

**Keep contribution-only rebalancing as the comparison baseline. Keep the bounded overlay optional.** In the 2015–2025 holdout, the overlay ended $7,961 behind the same policy without the signal. It reduced the largest month-end decline by 0.40 percentage points. Both took 15 months to recover from the trough. The difference persisted under every prespecified sensitivity. This study does not establish a durable market-timing advantage.

## What happened to the next $1,000?

The overlay can direct an entire deposit to cash when markets are calm. When the cash target falls, it can invest the next deposit but cannot spend the cash previously set aside. In the 132 holdout months it kept **39 whole deposits in cash**, compared with **10** under ordinary bands. When VIX was at least 25 it invested the full deposit in 20 of 20 months, compared with 18 for ordinary bands. The opportunity to invest *more* was small relative to the time spent holding cash.

The distinction matters in retirement. With deposits turned off, both contribution policies followed buy and hold exactly. Neither rule can change the sequence of withdrawals. A drawdown policy that can spend reserves would be a separate experiment with its own liquidity constraints.

## Holdout · January 2015 through December 2025

Each independent run began with $100,000 plus 132 monthly deposits of $1,000. Dollar amounts are reconstructed outcomes, rounded here for readability. Returns are annualized after trading costs. Loss is the deepest peak-to-trough drop in the month-end time-weighted index.

| Policy | Ending dollars | In Dec 2014 dollars | Time-weighted | Investor XIRR | Worst loss | Recovery | Average cash |
|---|---:|---:|---:|---:|---:|---:|---:|
| Buy and hold | $587,058 | $425,387 | 11.04% | 11.54% | 21.72% | 15 mo | 7.21% |
| December rebalance | $546,269 | $395,831 | 10.25% | 10.65% | 19.96% | 15 mo | 9.73% |
| Contribution bands | $544,582 | $394,608 | 10.21% | 10.61% | 20.24% | 15 mo | 10.25% |
| Value averaging | $516,067 | $373,946 | 9.68% | 9.95% | 16.25% | 10 mo | 20.08% |
| Legacy VIX | $487,840 | $353,493 | 8.88% | 9.26% | 16.19% | 14 mo | 32.39% |
| Bounded VIX + drawdown | $536,621 | $388,840 | 10.00% | 10.43% | 19.85% | 15 mo | 13.81% |

All six passed the illustrative $250,000 real accumulation goal in both development and holdout. The common loss interval in the holdout ran from December 2021 to September 2022. Buy and hold drifted to **87.48% equities** from 72%. Its ending wealth came with materially different exposure. Legacy VIX traded about 68% of average wealth annually including purchases and sales, versus 3.25% for bands. Their cumulative trading costs were $940 and $47. Conclusions here are conditional on one stock and bond pair and unequal realized risk.

## Did the result depend on the period?

| Policy | 2003–14 CAGR | 2003–25 CAGR | 2003–25 worst loss | 2007–09 CAGR | 2020 return | 2022 return |
|---|---:|---:|---:|---:|---:|---:|
| Buy and hold | 8.20% | 9.92% | 37.58% | −2.29% | 15.09% | −15.64% |
| December rebalance | 8.49% | 9.33% | 35.64% | −1.30% | 15.09% | −15.64% |
| Contribution bands | 8.13% | 9.37% | 34.13% | −2.13% | 15.32% | −15.62% |
| Value averaging | 7.97% | 8.33% | 38.15% | −2.66% | 16.56% | −16.57% |
| Legacy VIX | 6.46% | 7.64% | 35.75% | −1.89% | 17.95% | −11.93% |
| Bounded VIX + drawdown | 8.01% | 9.27% | 32.70% | −1.97% | 15.38% | −15.64% |

Each column starts fresh except the two full-path metrics, which share one uninterrupted path. Legacy VIX helped in the 2020 and 2022 restarts. In 2007–09 its drawdown reached 35.79%, worse than the 34.91% for bands. The full history’s bounded rule reduced the worst loss by 1.43 points and gave up $28,884 of terminal wealth against bands. Value averaging exceeded its available funding in 13 full-path months, by up to $47,523 at the signal. Its path is an aspiration, never an extra deposit.

### Sensitivity · bounded minus ordinary bands in the holdout

| Single change | Ending difference | Change in worst loss, percentage points |
|---|---:|---:|
| Base, 5 bp each way | −$7,961 | −0.395 |
| No trading costs | −$7,982 | −0.395 |
| 25 bp each way | −$7,876 | −0.392 |
| Illustrative taxable account | −$7,634 | −0.400 |
| Two-point band | −$8,473 | −0.394 |
| Ten-point band | −$8,886 | −0.397 |
| Neutral VIX 18 | −$5,444 | −0.121 |
| Neutral VIX 22 | −$9,576 | −0.486 |

Negative loss differences mean smaller declines. The taxable sensitivity left bands at $529,354 versus $523,554 for the December rebalance, reversing their base-case order. No parameter was chosen from the holdout.

### Retirement stress · 14 overlapping ten-year windows

Each January from 2003 through 2016 starts a new $500,000 portfolio. Take $2,500 each month in fixed nominal dollars, $300,000 total. Use cash first and sell the same fraction of remaining stocks and bonds to cover any balance, including fees. All 84 runs met every withdrawal. The hardest start by real ending wealth was 2007 for each policy.

| Policy | Lowest real ending wealth | Median real ending wealth | Worst month-end decline |
|---|---:|---:|---:|
| Buy and hold, bands and bounded, each | $384,193 | $637,580 | 41.40% |
| December rebalance | $406,538 | $566,539 | 36.66% |
| Value averaging | $394,381 | $605,709 | 41.04% |
| Legacy VIX | $329,067 | $475,085 | 35.72% |

Real balances use each window’s starting purchasing power. The withdrawal itself loses purchasing power. These overlapping windows do not support claims about lifetime success rates. Value averaging continues to target 6% growth on its opening sleeve with no new deposits. The legacy rule can sell and buy. Relative exposure and cash holdings matter even if all withdrawals clear.

## How to reproduce and challenge the result

[Design frozen in 3e460ab](PROTOCOL.md) · [Source URLs, retrieval timestamps and SHA-256](data/manifest.json) · [Frozen inputs](data/months.csv) · [All 288 runs](results/outcomes.csv) · [84 retirement runs](results/retirement.csv) · [Monthly audit](results/monthly.csv)

From the repository root with Python 3.11 and the project's Node dependencies installed, run the following offline.

```sh
python3 -m unittest discover -s research/strategy
node research/strategy/parity.cjs
python3 research/strategy/study.py --output /tmp/tophat-review
diff -r research/strategy/results /tmp/tophat-review
```

An optional new vintage uses Python requests and two new directories. Run `python3 research/strategy/prepare.py --fetch /tmp/tophat-source /tmp/tophat-vintage`. Compare checksums and derived rows before using a revised vintage. Raw provider replies remain outside Git. Exact replay uses the pinned monthly inputs. The study reads no customer data.

- **Inputs.** [SPY](https://finance.yahoo.com/quote/SPY/history/) and [IEF](https://finance.yahoo.com/quote/IEF/history/) use adjusted close ratios including reinvested distributions. Embedded expenses remain in the returns. For [13-week bill quotes](https://finance.yahoo.com/quote/%5EIRX/history/), take the prior month-end discount quote as a fraction d and accrue (1 − d × 91/360) raised to −days/91. This models a cash yield, without bill price changes or a sweep spread. Six unused daily IRX rows had null closes. All required month ends were present.
- **Timing.** Use the [Cboe VIX](https://www.cboe.com/tradable-products/vix/vix-historical-data) and adjusted SPY decline from the running high since August 2002 as of the penultimate session. Size dollar orders then. Mark holdings through the last session before executing those orders. Sell only available positions and scale buys proportionally to remaining cash after costs. Distributions are never added twice. CPI enters only real outcome reporting using [BLS CUUR0000SA0](https://www.bls.gov/cpi/factsheets/cpi-series-ids.htm). [October 2025](https://www.bls.gov/cpi/factsheets/approximating-missing-data.htm) is blank. Every reporting boundary has CPI.
- **Policy fidelity.** Python matches the current single-account allocation rule on the tested 80/20 sleeve, with zero crypto, no protected floor and exact cents. Parity checks the actual TypeScript implementation. The legacy reconstruction uses the cash curve and one-point deadband in commit 62c97c5. It isolates cash timing and excludes security selection and the 50% contribution boost. All runs start already invested at the same weights. Orders are dollar amounts, with fractional execution. Value-path misses measure pre-fee demand above signal wealth including the deposit.
- **Accounting.** Annualized time-weighted return chains month-end wealth after removing net external flows, divided by opening wealth. XIRR discounts actual cash dates using a 365-day year. Turnover is gross purchases plus sales divided by average closing wealth and elapsed years. Recovery is months from trough to regaining that peak. Blank recovery means still below the peak. Month-end sampling understates some intramonth losses.
- **Costs.** Base friction is 0.05% per dollar bought or sold. Additional tax is zero in the base run. The sensitivity uses assumed rates of 15% on equity distributions and positive realized average-cost gains, 24% on bond distributions and positive cash interest. Ex-date distributions estimate reinvested basis. No loss credits, tax lots, holding-period differentiation, state taxes or terminal liquidation. These are research assumptions, not a tax calculation.
- **Limits.** Reconstructed, retrospectively selected assets and revised market histories. Holdout means untouched by fitting during this study. Dates were already historical when the rules were designed. No claim of statistical significance, live execution or future returns. Neither a high ending balance nor a smaller drawdown alone establishes suitability.
