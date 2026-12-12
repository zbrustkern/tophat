# Strategy study · frozen design

December 12, 2026 · Sprint 0011 · Recorded before strategy results.

Use the last two common US trading sessions each month. Signal and size orders using the penultimate close. Execute at the next session's close, then mark that month. Never size a decision using the execution return. Use lagged short Treasury rates for cash. CPI is for reporting real outcomes only. Use adjusted SPY and IEF closes for total return, including distributions and embedded fund expenses. Use the daily SPY adjusted high since August 2002 through the signal close for drawdown. VIX is the closing index. Flag gaps, never fill using later observations.

Restart each period with $100,000 and the same 72% SPY, 18% IEF, 10% cash mix. Deposit $1,000 at each month end. Development covers Jan 2003–Dec 2014. Holdout covers Jan 2015–Dec 2025. Also report the full contiguous path. These are historical splits, not prospective performance. Do not tune on either split.

1. Buy and hold. Never sell to rebalance. Split new deposits 72/18/10.
2. Periodic. Split new deposits as above and rebalance each December to those fixed weights.
3. Bands. Follow Sprint 0008's contribution-only rule with a 10% cash target, 80/20 investment sleeve, five-point bands, no crypto, one account and no additional protected floor.
4. Value averaging. Seek 6% effective annual investment-sleeve growth plus $900 per month on a deterministic path starting at 90% of initial wealth. Limit purchases to cash plus the deposit. Sell excess back to cash. Record unmet path demands. Never borrow.
5. Legacy. Use the original cash curve clamped to 5–40% and one-point deadband, trading the 80/20 sleeve when outside the band. Isolate cash timing. Exclude the historical external 50% savings boost and speculative asset picks.
6. Bounded. Use Bands with the Sprint 0008 VIX and drawdown overlay, neutral VIX 20 and a combined five-point cap. It can redirect a deposit, never sell or redeploy existing cash.

Use 5 basis points one-way trading friction and zero additional taxes as the primary case. Show friction at zero and 25 bp, a stylized taxable sensitivity, bands at 2 and 10 points and VIX centers at 18 and 22. Keep costs inside the account. Track total traded value, costs, cash exposure, time-weighted returns, dated investor returns, peak-to-trough loss and recovery, terminal purchasing power and misses. Use $250,000 of starting purchasing power as an illustrative accumulation goal in each split.

For sequence risk run every complete rolling 120-month window starting in January with $500,000, no deposits and $2,500 fixed nominal month-end withdrawals. Report withdrawal shortfalls and end wealth. Use the same cash-first, then proportional liquidation convention for every strategy. Keep contribution-only rules inactive without deposits. Show stress windows 2007–09, 2020, and 2022. Report assumptions and limitations alongside results. No UI or policy changes.
