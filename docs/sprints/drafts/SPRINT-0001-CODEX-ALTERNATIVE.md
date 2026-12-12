# Alternative considered by the Codex orchestrator — lead with retirement

## Overview and use cases

Lead with a paired, read-only retirement example. Open /income with a local baseline, try 10% to 12% and reset. Open /savings independently and move the monthly target by $2. Surface the two deltas immediately. Leave the existing saved plans intact. Defer the previously agreed College restoration one iteration.

## Architecture

Use the same dated assumptions and one projection function for fixed contributions. Solve for the level contribution in reverse. A flat salary and no taxes, growth, match, or escalation give an exact proof. For $120,000 each year over 10 years from zero, 10% and 12% produce $120,000 and $144,000, or $400 and $480 monthly at the example 4% annual withdrawal assumption. $402/month needs $120,600, so level savings rise from $1,000 to $1,005 per month. A changed payroll contribution need not have the same effect on take-home pay under other assumptions.

## Implementation plan and files

1. In src/lib/retirement/, add independent numeric fixtures and functions for accumulation and withdrawal. Include month zero, explicit retirement month, precision rules and invalid cases.
2. In IncomePlanner and SavingsPlanner, introduce local baseline and variant values, display adjusted totals and deltas, and expose reset. Keep the comparison isolated from household state and saving.
3. Verify desktop, mobile and keyboard use, including a 35-year example. Use a standalone fixture first. Keep manual calculation paths comparable to existing saved-plan paths.

## Definition of done

Both original questions are answerable independently without setup, even for small changes. Changes and reset make zero database writes and leave other plans alone. Reversing a matched, feasible level contribution reproduces it within one cent per month.

## Risks, dependencies and open questions

The library and selector remain unsafe for new plans, persisted comparison is missing, and the alternate preview could fork existing calculations. The two editors have different assumptions and horizons. Shipping both together compromises independent sign-off. Should this instead be an acceptance example for consecutive Income and Savings sprints following College?
