# Independent review request for Antigravity

Please give me a second opinion on Tophat Financial before we build. Review only. Leave code, data, deployments and planning files unchanged. Return the review in chat.

Tophat began with two independent retirement tools. Income projects what saving at my current pace could produce in retirement. Savings works backward from a retirement income goal to what I need to save today. Their purpose is scenario planning. I should be able to try saving two more percentage points or raising my retirement income goal by just $2/month, see what changed, and keep my original plan. The dashboard and a later move to finance.notzeke.com with shared Firebase identity come after the individual tools earn trust.

Please form your own view of the smallest useful change first. Then read docs/widget-review.md, docs/household-reconciliation.md and docs/sprints/SPRINT-0001.md in the Tophat repository. Check the code and history where available, including 20b8eef and 0037dbb. PlannerPy is a sibling repository. Flag anything you cannot verify.

Please address these questions.

1. Should we start with safe plan creation, College, or a retirement tool? What would you remove from our first sprint? Give one demo that proves the first increment is worth shipping.
2. Trace an existing plan A through New, edit, discard, failed save and reopen. Could A be overwritten or a household total change without the user intending it? Check route state, preview links, Firestore reads and writes, automatic selection and scenario inclusion.
3. Recompute the retirement examples independently. Assume $120,000 flat annual salary, ten years, zero initial balance, return, taxes, match and escalation, and a 4% annual withdrawal assumption. Compare 10% vs 12%, then $400 vs $402 monthly retirement income. Add one nonzero-return counterexample that could expose a timing or rounding error. Explain when the two directions should agree.
4. What should stay local to each calculator, and what is worth sharing now? Challenge anything that would couple a widget to onboarding, another planner or a future dashboard.
5. What must be addressed before people rely on the current recommendations or save financial data? Separate immediate containment from future integration work.
6. Should Income and Savings remain independent entry points, become two modes of one Retirement tool, or be reorganized differently? Preserve both questions. Identify exactly which calculations, stored fields or dashboard totals you would retire.
7. Stress-test the proposed rules for overlapping sources. Follow a $1,000 payroll deposit repeated in Budget and Portfolio against a $1,005 goal requirement. Then try two genuinely separate $1,000 transfers, a partially replaced household income estimate, one account pledged to two goals, and an expired link. Show which source wins, what remains uncertain and whether cash, net worth or goal progress changes. Find at least one counterexample.

Start with your verdict. Rank findings by severity, cite file paths and lines where possible, propose a failing example for each material issue, and end with your revised first sprint and the decisions I need to make. Please avoid an implementation or broad rewrite.
