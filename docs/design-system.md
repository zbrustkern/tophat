# Tophat Financial design system

**Canonical UI standard · Version 1.0 · December 12, 2026**

This is the design authority for new and changed Tophat interfaces, including guest, demo, account and administrative views. It defines the intended experience. Existing screens and utilities vary in how closely they follow it. Use this guide when they disagree. The [brand artwork brief](../ART_DECO_BRAND_SPEC.md) covers illustration and logo production.

**A person should be able to explain what they can change, what it costs today, what it changes later and whether their original plan is safe.** Design around those questions.

[Reference example](#reference-example) · [Foundations](#foundations) · [Components](#components) · [Financial information](#financial-information) · [Language](#language) · [Review checklist](#review-checklist) · [Maintenance](#maintenance)

## Reference example

![College comparison with a stepped gold fan, a prominent enrollment estimate and a monthly deposit control beside it](design/college-comparison.png)

*Design study with synthetic figures.* [View the narrow layout at 320 px](design/college-comparison-mobile.png). The image illustrates emphasis and grouping. The interaction and accessibility requirements below apply even where the illustration omits a control.

A parent asks, “What if I save $500 a month instead of $100?” The answer belongs beside the amount they changed.

> **$60,000 estimated at age 18**
>
> Saving $400 more each month adds $48,000 by enrollment. That covers your $60,000 goal in this estimate. Your starting point stays unchanged.

| Measure | Starting point | What if | Change |
| --- | ---: | ---: | ---: |
| Monthly deposit | $100 | $500 | +$400 |
| Balance at enrollment | $12,000 | $60,000 | +$48,000 |
| Amount still needed at enrollment | $48,000 | $0 | −$48,000 |

The child is 8. Both estimates use 120 monthly deposits, an opening balance of $0, 0% annual return and a goal in enrollment-year dollars. The balance is measured before withdrawals. These are test inputs, never suggested defaults.

- **Desktop** — Keep the amount and result side by side. Place assumptions, a precise comparison table and the chart below the summary.
- **Phone** — Pair the result and editable amount in one short block before secondary inputs. Stack comparisons by measure when four columns stop fitting. Retain the starting point, proposed amount, difference and units in each group.
- **Interaction** — Support exact typed amounts, even when a slider is present. Reset restores the starting inputs and result. Exiting an unsaved comparison explains what will be lost. Saving a separate scenario must leave the original intact.
- **Acceptance** — Enter $100 again and verify zero difference. At $0, show a $60,000 gap. At $800, show $96,000 at enrollment and $36,000 above goal. The original projection stays at $12,000 throughout.

## Foundations

### Identity

Tophat borrows from 1920s Art Deco through proportion, symmetry, tailored typography and fine metalwork. The working area should feel as easy to read as a personal ledger. Give someone starting with $0 the same care as someone managing seven figures.

- Keep the top hat and spaced wordmark. Use the detailed crest at generous sizes on welcome or identity surfaces. At compact sizes use a simplified silhouette or the wordmark alone.
- Choose one decorative gesture per page opening, such as a stepped fan or a double brass rule. Keep it outside text, plots, fields and focus indicators. Hide purely decorative elements from assistive technology.
- Keep working surfaces quiet. Use spacing and alignment before adding a panel. Avoid diagonal patterns behind data, repeated gold frames, glass effects, glowing icons and stacked shadows.
- Use consistent 16–20 px utility icons with 1.5–2 px strokes and `currentColor`. Pair unfamiliar symbols with visible text. Give Overview and My Plans distinct symbols. Reserve custom geometric line art for brand moments.

### Color roles

The default theme is dark. Hex values below are authoritative sRGB targets. Names are semantic CSS roles, including roles that still need implementation. Components consume roles, even where two roles share one value.

| Role | Value | Use |
| --- | --- | --- |
| `--background` | `#0A0A0A` | Onyx page and navigation shell |
| `--card`, `--popover` | `#171B1C` | Opaque charcoal panels and menus |
| `--secondary`, `--muted` | `#222827` | Neutral field fill, secondary action and quiet inset |
| `--accent`, `--accent-foreground` | `#303937`, `#F6F2E8` | Hover surface and text for secondary actions and menu items |
| `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground` | `#F6F2E8` | Ivory titles, financial amounts and body copy |
| `--muted-foreground` | `#B5BAB7` | Supporting copy, axes, units and source labels |
| `--border` | `#393F40` | Decorative rules only |
| `--input` | `#808B89` | Boundary needed to identify a control |
| `--primary`, `--ring` | `#D4AF37` | Deco gold for the primary action, focus and a small selection marker |
| `--primary-foreground` | `#0A0A0A` | Text and icons on a filled gold action |
| `--primary-hover` | `#E4C65D` | Hovered primary fill with the same onyx text |
| `--brass` | `#C5A059` | Architectural detail and pressed primary fill |
| `--chart-baseline` | `#8CBAD5` | Starting point, dashed line |
| `--chart-scenario` | `#D4AF37` | Proposed change, solid line |
| `--success`, `--warning`, `--error` | `#87D6AC`, `#F3C17B`, `#FF9999` | Status text and icons on dark surfaces, respectively |
| `--destructive`, `--destructive-foreground` | `#FF9999`, `#0A0A0A` | Filled destructive confirmation and its text |

Gold indicates emphasis. It carries no judgment about gains, losses or financial health. Use an explicit status word or icon with text. Pair foregrounds with their intended surfaces. Never drop a light results panel into a dark screen with inherited gold text. Any additional theme needs its own tested pairs.

**Reference contrast** — Onyx on gold measures 9.42∶1, ivory on charcoal 15.52∶1, supporting text on charcoal 8.82∶1 and the control boundary on the neutral field 4.26∶1. Recheck actual rendered pairs after opacity, overlays, hover and autofill.

### Typography and layout

Use Outfit for identity, headings and the main result. Use Inter for reading, navigation, controls and dense numeric comparisons. Use sentence case. The numbers below are CSS pixels at the default text size. Implement text in scalable units and allow browser zoom.

| Role | Size / line height | Weight |
| --- | --- | ---: |
| Main result | 36 / 44 compact, 44 / 52 wide | 600 |
| Page heading | 30 / 36 compact, 36 / 44 wide | 600 |
| Section heading | 20 / 28 | 600 |
| Body and editable values | 16 / 24 | 400 |
| Labels, actions, navigation and table values | 14 / 20 | 500 |
| Supporting explanations | 14 / 20 | 400 |
| Short section marker or chart tick | 12 / 16 | 500 |

Only the wordmark and short section markers use widely spaced capitals. Keep essential labels at least 14 px. Use tabular figures for aligned or changing values. Pick heading elements by document order independently of visual size.

- **Spacing** — Use 4, 8, 12, 16, 24, 32 and 48 px. Start with 8 between label and control, 16 between related fields, 24 between groups and 32 between sections.
- **Geometry** — Use 4 px control corners, 6 px panel corners, 1 px rules and at least 44 × 44 px for touch targets. Let controls grow vertically when text wraps.
- **Available space** — Start with 16 px phone gutters, 24–32 px wide gutters and a 72 rem maximum working width. Keep explanatory copy near 65 characters per line. Base layout changes on usable space after navigation and padding.
- **Reflow** — Stack before labels collide or currency breaks. A 256 px sidebar and three totals must earn their space independently. Keep the whole page within the viewport. Reserve local horizontal scrolling for genuinely two-dimensional detail with accessible headers and a visible summary.
- **Motion** — Use short transitions of 120–180 ms for interaction feedback. Honor reduced motion. Avoid count-up animations, persistent pulses and animated balances that delay reading.

## Components

### Page structure

1. **Orient.** Identify the task, active plan and data scope. Use one plan switcher with one route to create a new plan. Keep demo or guest persistence information visible without covering controls.
2. **Ask.** Put the smallest useful set of inputs first. Show consequential assumptions near the answer and group secondary controls under clear headings.
3. **Answer.** Present the amount, unit, milestone and estimate status together. Show a material caveat beside the affected number. Let the reader inspect assumptions and sources.
4. **Act.** Give the next decision one prominent action. Keep reset, alternatives, setup, account and upgrade actions at appropriate lower emphasis.

On first use, offer a starting estimate and direct access to individual planners. Give peer goals equal visual weight. With saved plans, make returning to a plan easy. Keep promotional content outside the calculation flow.

### Interaction contracts

| Component | Required behavior |
| --- | --- |
| Navigation | Use native links for destinations and buttons for actions. Mark the current page with text or shape and `aria-current="page"`. Name the mobile menu control and expose its expanded state. |
| Button | One filled primary per task. Use an outline for a secondary decision and quiet text for utilities. Show hover, pressed, busy, disabled and keyboard focus states. Keep a visible name during saving and prevent duplicate submission. |
| Panel and plan preview | Group one decision or result. A clickable preview needs an actual link and a visible affordance. Keep edit and delete controls separate from the link. Static cards have no hover lift. |
| Field | Provide a persistent label, unit, value and associated help or error. Use the appropriate input mode. Keep partially typed numbers editable. A placeholder cannot carry essential meaning. |
| Inherited value | Show readable text and its source, such as “7% · From household settings”. Offer a source link or an explicit override where supported. Distinguish inherited, locally edited and unavailable values. |
| Toggle or choice | Use a switch for an independent on/off setting and a named group for mutually exclusive choices. Explain any change to the source of a financial input before applying it. |
| Dialog or drawer | Name it, move focus inside, contain focus while modal, support Escape and restore focus on close. Confirm destructive actions by naming the affected plan and consequence. |
| Feedback | Put errors near the affected control and preserve the draft. Announce settled calculation updates politely. Give failures a recovery action. Never rely solely on a disappearing toast. |

Use a visible 2 px focus outline with 2 px separation. On gold controls, preserve an onyx gap so the ring stays distinct. Sticky headers, banners and the on-screen keyboard must leave focused controls reachable.

### States and recovery

| State | What the person should see |
| --- | --- |
| Loading | A named pending state with stable layout. Avoid temporary zero balances or “No plans yet”. |
| Empty | A helpful first action, such as “Start a plan”, with an optional sample path. |
| Missing or invalid input | Name the field and the fix. Withhold affected results or mark the last valid result as out of date. |
| Provisional or incomplete data | State what is missing, which figure it affects and where to review it. Keep valid independent tools available. |
| Unchanged or unsaved | Distinguish saved work, a local draft, a tab-only preview and disposable demo edits. State what survives exit. |
| Save in progress or failed | Confirm success only after persistence succeeds. On failure keep edits and offer retry. A load failure also needs a retry path distinct from first use. |
| Comparison source changed | Keep the starting point stable. Disclose the changed source or date and offer to restart with current inputs. |

## Financial information

### Amounts and estimates

- Format with a shared locale-aware formatter. For US dollars show grouped currency, such as **$8,333.33 per month** for a $100,000 annual amount. Preserve full precision in the model. Changing display periods or blurring an untouched field must not overwrite the original.
- Use whole dollars for a projection summary when rounding cannot obscure the decision. Preserve meaningful cents and small changes in detail. Keep dollar signs, signs and digits together. Never truncate or ellipsize a balance.
- Distinguish entered **$0**, missing **Enter income**, unavailable **Unavailable** and pending **Calculating…**. Suppress negative zero. Never display non-finite values.
- Label monthly versus annual, gross versus take-home, current versus future dollars and percent versus percentage-point changes wherever they affect interpretation. Explain whether an amount is a target, estimate, planned payment or confirmed contribution.
- Separate editing, saving and household inclusion. A required contribution is an estimate. A scenario remains separate until explicitly adopted. Show what contributes to totals and identify unresolved overlaps. See [household reconciliation](household-reconciliation.md) for product context.

### Charts and comparisons

- Use identical units, assumptions and milestone dates for comparable values. Identify any intentionally changed assumption. Label each series directly or with a visible legend that includes line style.
- Use a 2 px dashed blue baseline and a 3 px solid gold scenario. Give coincident values a textual “No change” result. Distinguish categories through labels, shape or pattern alongside color. Avoid a sequence of similar golds.
- Label axes, dates and units. Keep essential values and the takeaway available without hover. Supply an accessible chart name, a concise interpretation and a table or equivalent values for detailed comparisons.
- Keep table headers associated with cells. Right-align figures, show signed changes and explain their effect. “$48,000 less to fund” conveys the benefit of a negative gap change. Never equate every positive number with success.
- Use one source for the headline, comparison rows, tooltip and chart endpoint. Label different dates or scopes explicitly. Never imply that a projection is guaranteed.

## Language

Write for someone making a decision about their own money. Be direct, calm and specific. Explain technical terms where they first help. Use the same task name in navigation, headings, empty states and recovery messages.

| Instead of | Prefer |
| --- | --- |
| Tactical execution | Other tools, or name the task directly |
| Float maximization | Interest earned before your card payment |
| Granular holdings | Investment details |
| Disaster simulator | What if markets fall? |
| Global synced | From household settings |
| Configure settings | Review assumptions |
| Persistence error | We couldn’t save your plan. Your edits are still here. Try again. |

Use the last example only when the draft is intact. State the actual outcome. Preserve the two retirement questions, “What could my current savings provide?” and “How much do I need to save?” They lead to different inputs and answers.

## Review checklist

Use [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/) as the accessibility target. Tophat’s 44 px touch target and type scale are product defaults. Check the affected states in a browser and record the evidence in the change description.

- [ ] A first-time user can identify the next action, the answer, its period and what is saved. No upgrade prompt competes with the financial task.
- [ ] At 320, 390, 768 and 1440 CSS px, long names and seven-digit balances fit. Check 200% text resizing and reflow at 400% zoom on a 1280 px viewport. Test the mobile keyboard and sticky elements.
- [ ] Text meets [minimum contrast](https://www.w3.org/TR/WCAG22/#contrast-minimum) of 4.5∶1 for ordinary text and 3∶1 for large text. Required control boundaries and meaningful graphics meet [non-text contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast) of 3∶1 against adjacent colors. Check actual rendered states.
- [ ] Complete the task by keyboard. Verify visible focus, accessible names, screen-reader announcements, modal return focus, reduced motion and chart interpretation without color or hover.
- [ ] Exercise loading, empty, valid zero, missing, invalid, negative, inherited, stale and failed-save states where applicable. Confirm edits survive recoverable errors.
- [ ] Verify formatting and units across summaries and details. For comparisons, check the baseline, a change in each direction, no change and reset. Use the [College example](#reference-example) as a reproducible fixture.
- [ ] Include narrow and wide screenshots with synthetic data, relevant component or interaction tests, and any remaining limitations. Never publish personal financial data in review evidence.

## Maintenance

**Where changes belong**

| Concern | Repository location |
| --- | --- |
| Canonical visual and interaction decisions | This document and its [reference images](design/) |
| Theme values and aliases | [Global CSS](../src/app/globals.css) and [Tailwind configuration](../tailwind.config.ts) |
| Fonts, shell and navigation | [Layout](../src/app/layout.tsx) and [navigation](../src/components/NavBar.tsx) |
| Shared controls and charts | [UI primitives](../src/components/ui/), [plan fields](../src/components/PlanFormElements.tsx) and [chart container](../src/components/ui/chart.tsx) |
| Worked product reference | [College planner](../src/components/CollegePlanner.tsx) and [College chart](../src/components/CollegeChart.tsx) |

Define runtime values once in the theme and expose semantic aliases to Tailwind and charts. The current theme uses HSL channels. Convert the canonical sRGB values accurately when using that representation. Avoid route-specific color literals, broad field overrides and duplicate chart palettes. Extend a shared component when the same behavior is needed across planners.

For a new pattern, document its purpose, states, keyboard behavior, narrow layout and example here in the same change. Record intentional exceptions in the pull request with their reason and scope. A local exception does not change the standard. Update the version, date and decision record when changing a shared rule. Keep reference images synchronized with material visual changes.

### Decision record

**1.0 · December 12, 2026** — Established the dark Art Deco palette, typography, controls, financial display conventions and review criteria. The design review of the December 12 local build at `f9095e9` found low-contrast Wallet headings, clipped tablet totals, excess decimal precision and mobile results far from edited inputs. These observations explain the rules above. Subsequent builds may differ.
