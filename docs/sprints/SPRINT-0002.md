# Sprint 0002 · Save an alternative without changing the household

Implementation complete on the feature branch · December 12, 2026 · [Verification](evidence/SPRINT-0001/README.md)

## What to try

1. Open a saved College plan A. Choose **Try a change** and adjust the monthly contribution. Choose **Save as separate scenario**. The new document has its own ID, a variant label and a reference to A. Reopen both.
2. Use **New Plan** to add a different plan. It starts independently and can be included from Settings. Test an empty selection and a deliberate choice of multiple jobs.
3. Open the dashboard. Check that saving or reordering an alternative leaves the original household totals intact. Compare a manually entered take-home budget with a budget using household pay.

## Boundaries implemented

- [Selection](../../src/lib/householdSelection.ts) filters variants before resolving IDs. Singular legacy choices still load. Explicit arrays, including empty arrays, win. Editing a selection clears the old singular value. An existing single unmarked legacy plan remains eligible when a new standalone plan is added. Unmarked legacy portfolios retain their former default inclusion. Ambiguous or missing selections surface warnings.
- [Cash flow](../../src/lib/calculations/cashFlow.ts) and the [dashboard preview](../../src/hooks/useMasterCalculations.ts) share the Budget calculation. Observed pay is already net. Estimates using household assumptions combine taxable pay before one illustrative tax calculation. Jobs using a local rate retain that assumption and mixed estimates are flagged. A manual housing bill takes precedence by default when recognized. The user can explicitly include linked costs.
- A payroll deposit participates once. A goal requirement or Portfolio contribution assumption never creates a second deduction. Holdings determine account value when available. Each included portfolio compounds once at its own return. Multiple goals linked to the same account produce a warning. The former retirement guess, plan-count score and automatic next-dollar amounts are absent.
- Optional setup previews independent records and saves one batch with stable IDs. It leaves household selections alone. A future purchase is a goal. Settings protects payor names while referenced.

## Limits and next review

This is an interim household preview. Selecting Income plans replaces the baseline income list as a whole. Without selected jobs the household can still use Settings income. Confirm partial coverage manually. The preview cannot identify arbitrary manual rows that repeat payroll or infer ownership of an opening balance. It omits unconfirmed goal transfers, account withdrawals and distribution eligibility. Explore dated replacements, allocations and transfer IDs with the [collision cases](../household-reconciliation.md) before enabling recommendations. No scenario promotion, automatic merging, backfill or identity migration ran.
