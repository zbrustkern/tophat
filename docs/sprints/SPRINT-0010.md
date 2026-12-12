# Sprint 0010 · Adopt one change from the unified dashboard

## Pyramid Index

- **L0** · Compare household outcomes and choose whether to update the baseline.
- **L1** · Use one proposal ID through cash flow, account allocation, target progress and withdrawal events.
- **L2** · [Implementation plan](#implementation-plan) · [Acceptance](#acceptance)

## Implementation plan

Show before and after, source assumptions, unresolved claims and changes to downstream milestones. Include explicit dates for job changes, deposits and withdrawals. Use a versioned transaction on acceptance with idempotent transfer IDs. Retain standalone scenarios and support reversal. Verify all affected readers and snapshots.

## Acceptance

Dismiss, reset, failure, stale inputs and switching profile leave the baseline intact. A repeated acceptance counts once. A home withdrawal reduces the account available to retirement. No brokerage orders.
