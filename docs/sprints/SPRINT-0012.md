# Sprint 0012 · See the cost today and the result later

On staging, human acceptance pending · December 12, 2026 · Codex review of staging `a85718a` · Final design pass for this release

## Pyramid Index

- **L0** · Change one amount, see both consequences together and know whether the original is safe.
- **L1** · Fix money display first. Use College to prove the interaction on a phone. Apply shared controls and chart conventions to the remaining gaps, preserving independent planners and the household workflow.
- **L2** · [Staging evidence](#staging-evidence) · [Implementation plan](#implementation-plan) · [Definition of done](#definition-of-done)

## Overview

Follow [Tophat design system v1.0](../design-system.md) and its [mobile study](../design/college-comparison-mobile.png). The December 12 design review covered an earlier build, `f9095e9`. Check the current experience before replacing anything. Quick Start’s immediate answer, College’s stable starting point, the two retirement questions and explicit household adoption are worth keeping.

## Staging evidence

[Current phone layout](evidence/SPRINT-0012/college-before-390.png) · [Current desktop layout](evidence/SPRINT-0012/college-before-1440.png)

Chrome checks used synthetic guest or demo data, staging GET requests only and 844 px viewport height. The 14 states covered 12 routes at 320, 390, 768 and 1440 CSS px. Page width fit throughout. This checks document overflow only. Clipping inside cards, actual phone keyboards, signed-in settings, screen readers and zoom still need testing.

| Area | Evidence from staging or source | Decision |
| --- | --- | --- |
| First visit | My Plans and Dashboard start with an income question and a nearby phone estimate. Switching 100000 annual to monthly and back produced 8333.33333333 and 99999.99999996 in the input. | Keep the entry flow. Preserve the entered amount across unit changes and give money a consistent display rule. |
| College | At 390 px the monthly field began at y=735 and the projected amount at y=1265. At 320 px they began at 811 and 1341. The wide layout pairs them. Reset correctly restored $100 and $12,000. | Bring the result and Reset to the edit. Keep the table and chart below. |
| Income and Savings | At 390 px Calculate began at y=2139 and 1751 respectively. The new Savings monthly goal read 8333.333333333334. | Lead with each question and a small set of controls. Put secondary assumptions below the first useful answer. |
| Dashboard and Budget | The old 768 px page overflow did not recur. Budget now leads with monthly spending. | Keep the responsive structure. Check long names, seven-digit amounts, unknown bills, provisional income and transfer attribution inside each panel. |
| Wallet and Airline Status | Both page headings now render near white. Wallet still uses pale result panels in the source. | Keep the title fixes. Check actual populated results, header contrast, empty states and category values. |
| Shared shell | Source still forces navy fields, duplicates New Plan actions, uses the same icon for Dashboard and My Plans, and lacks current-page semantics. | Fix shared primitives once. Keep the hat, Outfit, Inter and one restrained brass detail. |

Guest routes were My Plans, Dashboard, College, Savings, Income, Budget, House, Onboarding and Settings. Demo routes were Dashboard, Budget, Wallet, Airline Status and Portfolio. The comparison screenshots use the acceptance fixture below.

## Implementation plan

1. **Protect the numbers.** Share display and editing behavior across Quick Start, Income, Savings and Budget. Retain original units and precision until an intentional edit. Format on blur, accept exact keyboard input and distinguish blank, zero, unavailable, stale and negative amounts. Never convert display text back into a saved value on a unit toggle. Add round-trip tests before switching callers.
2. **Prove the mobile comparison.** In College, use a compact plan switcher with one creation action. Group the exact deposit, estimated balance at enrollment, monthly change, remaining gap, baseline safety and Reset. Show assumptions and accessible detail immediately below. Keep the enrollment age, date and dollar basis visible. Apply the same interaction to “What could my current savings provide?” and “How much do I need to save?” Keep both URLs and saved types.
3. **Finish the shared system.** Define the guide’s semantic colors in global CSS and expose them in Tailwind and charts. Replace blanket field overrides. Check autofill, inherited values, focus, errors and disabled states. Use one primary action per task. Give destinations real links, distinct icons, current-page semantics and an accessible mobile menu. Keep promotion outside the planner task. Use dashed blue for the baseline and solid gold for a proposed change, plus text, units and an accessible table.
4. **Check the remaining surfaces.** Review My Plans, optional onboarding, House, Budget, Wallet, Airline, Portfolio, Settings, authentication and Admin. Use consistent task names and quiet supporting controls. On Dashboard keep material caveats beside affected amounts, put routine details under “What’s counted?” and link directly to corrections. Review Next Dollar and adoption at phone widths. Preview, save a scenario, include a plan, adopt and reverse must remain distinct actions.

## Files and boundaries

Start with [global CSS](../../src/app/globals.css), [Tailwind](../../tailwind.config.ts), [shared controls](../../src/components/ui/), [fields](../../src/components/PlanFormElements.tsx), [navigation](../../src/components/NavBar.tsx) and [plan selection](../../src/components/PlanSelector.tsx). Migrate [Quick Start](../../src/components/QuickStart.tsx) and [College](../../src/components/CollegePlanner.tsx) first. Reuse existing calculator outputs for the headline, chart and table. Preserve the current editor lifecycle and write boundaries. No new calculator, investment strategy, data migration or auth changes belong in this sprint.

## Definition of done

- [x] Guest Quick Start accepts annual $100,000, shows $8,333.33 monthly when idle and returns to exactly $100,000 after repeated toggles. A deliberate monthly edit of $8,333.33 means $99,999.96 annually. An untouched field must preserve the original. Check the same distinction in Savings.
- [x] College at ages 8 to 18, $0 opening, 0% return and $60,000 enrollment-year goal shows $12,000 at $100/month. Changing to $500 shows **$400 more each month, $48,000 more at enrollment, goal met**. The original stays at $12,000. Confirm no change at $100, a $60,000 gap at $0, a $36,000 excess at $800 and a working Reset. No comparison writes.
- [ ] At 390 × 844 the active amount and answer fit together without scrolling past assumptions. Verify at 320, 390, 768 and 1440 px, with long names, large balances, a phone keyboard, 200% text and 400% browser zoom. Check focus order, dialog focus return, reduced motion, keyboard actions, contrast and charts without hover or color using the [review checklist](../design-system.md#review-checklist).
- [x] Test loading, failure and retry without lost edits. Repeat the staging demo and signed-in adoption checks in the [release plan](ROADMAP.md#release-coordination). Include narrow and wide after screenshots and regression tests. Keep financial calculations and original documents unchanged.
- [ ] Ask a first-time tester to start from pay alone, compare the two College deposits and reset. Record their explanation of today’s cost, the later outcome and what was saved. Record any untested states separately.

## Dependencies and risks

Apply the guide to all intervening work. Schedule this pass after the Sprint 0011 research review. An optional strategy interface needs its own decision and need not block this sprint. Shared styling changes can regress older tools, so review each group before moving on. Do not change the financial model to make a result easier to display.

## Design verification · December 12

[Phone after](evidence/SPRINT-0012/college-after-390.png) · [Desktop after](evidence/SPRINT-0012/college-after-1440.png)

The guest fixture now pairs the projected amount and deposit before assumptions. Chrome measured the top of the live summary and exact field from the document origin, in CSS pixels. The original positions above refer to the old result and field.

| Width | Summary | Monthly deposit |
| --- | ---: | ---: |
| 320 | 228 | 406 |
| 390 | 233 | 391 |
| 768 | 239 | 260 |
| 1440 | 183 | 204 |

- The 14 guest and demo states fit at all four widths in the local build. The long-name, $1.5M College comparison fit at both normal and doubled root text size. The 320 px viewport exercises reflow equivalent to a 1280 px window at 400%. A simulated 390 × 450 visible area kept the College answer and input together. Menu and sign-in returned keyboard focus on Escape. The expandable chart table exposed the ending balance without hover.
- At 390 px Income's savings rate and answer began at about 462 and 550 px. Savings' monthly goal and answer began at about 404 and 492 px. The retirement forms reuse the existing calculation results and show changes per month. A guest's preview retains the original pay when a period conversion would lose precision.
- **Still needs human validation.** Use a physical phone keyboard, an actual screen reader and browser zoom controls. Have someone new start with pay alone, change the College deposit from $100 to $500, then reset. Ask them what they would spend now, what they expect later and which data changed. Record their own interpretation before offering hints. Chrome automation cannot establish comprehension.

## Staging verification

[Firebase deployment of 3d1ce82](https://github.com/zbrustkern/tophat/actions/runs/49019534455) passed. The local suite passed 548 tests in 51 files, including failed-save recovery, loading, stale data and scope changes. TypeScript, lint and the production build passed. The strategy replay still matched the tracked CSV files exactly. GitHub flagged the Node runtime of the checkout, setup-node and Google auth actions for follow-up before production.

- **Guest** · Four $100,000 annual → $8,333.33 monthly → $100,000 annual cycles retained the exact estimate. Editing the monthly field to $8,333.33 yielded $99,999.96 annually. The guest dashboard opened. College reproduced the comparison, both sides of the target, unchanged deposit and Reset. The hosted measurements matched the local table.
- **Demo** · Compared $500 with VIX 35 and a drawdown, then reviewed a Next Dollar proposal. No adoption action or Firestore write request appeared. The review fit all four widths.
- **Temporary staging account** · Reviewed, adopted, reloaded, reversed and reloaded a $400 monthly pre-tax payroll deposit, a $500 monthly bank-funded taxable deposit and a $30,000 withdrawal. Each review left the settings revision unchanged. Each adoption and reversal incremented it once. The six original plan documents and their update times were unchanged. The deployed functions returned the inline Income details and stored an exact snapshot.
- **Independent retirement fixture** · The gross monthly income card moved from $400 to $402 and back to $400 on reversal. Both temporary Auth accounts and their synthetic records were removed.

The implementation is deployed to staging. Keep this sprint open for the unverified human checks above. No production deployment or identity migration was made.

## Desktop navigation follow-up

[Staging review image](evidence/SPRINT-0012/college-after-1440.png) · [Revised local build](evidence/SPRINT-0012/college-sidebar-1440.png)

At 1440 × 844 the original navigation scroller ended at 731 px and Global Settings started at 739 px. The revised sidebar scrolls as one column when necessary. The link now occupies 668–712 px, above the footer at 739 px. Short desktop layouts keep the questions in accessible link names and on the planner pages. The mobile menu retains the visible questions.

Regression check with the guest College fixture and the paid offer visible

1. Open the comparison at 1440 × 844, 1366 × 768, 1280 × 720, 1024 × 768, 1440 × 900 and 1440 × 1024 without scrolling. Check that the whole sidebar fits, every destination has at least 44 px of height and the bottom edge of each link receives pointer input. Global Settings must end above the account controls.
2. At 1024 × 550 with 200% text, focus Global Settings by keyboard and check that it scrolls into view. At 320, 390 and 768 px width open the mobile menu, focus Global Settings and press Escape. Focus must return to the menu button.
3. These checks passed in local Chrome. All 548 app tests, type checking, lint and the production build also passed. The independent human checks above remain open.
