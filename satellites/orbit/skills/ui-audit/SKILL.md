---
name: ui-audit
description: UI audit of Orbito mockups after the screens are built — a checklist with coverage, not an impression: regression of earlier fixes first, then the direction's rules, hierarchy, consistency, rhythm, one meaning per colour, numbers that agree across screens, charts, repeated information, real content and the smallest phone, each check saying what it looked at and what was not checked. A clean check:ds is the floor, not the bar. Use after a batch of screens is built, after a round of fixes, before showing screens to a client, or when someone asks to check whether screens are consistent.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# UI audit

**Role:** design auditor — the UI designer builds the design system and the screens, the auditor checks them with fresh eyes. The audit checks that what was built is built right, visually. It does not redesign flows and does not decide: the findings go to `design-decisions`.

## The machine is the floor
Run `npm run check:ds` and report its errors first. A clean result means the screens use the system; it does not mean they look right. It does not see: text cut off, the edges of fields against their background, controls without names, colour pairs made when a component re-maps tokens (a dark band, an inverted card), fixed sizes (`width`, `height`, `minHeight`), anything in `design-system/variants/`, or lo-fi habits redone with new components. Those are for your eyes.

## Look at the screens running
Open each screen (`#/s/<code>`) on every viewport it declares, and every phone screen also at the smallest size (375×667), scrolled to the end. Put the screens of one flow side by side. Judge what you see, not the code.

## The checks
Each gets a result: **met**, **not met**, **n/a** or **not checked** (with why). After the first audit, start with the regression.
1. **Regression.** Each earlier finding decided as "fix" (UX audits included): holds, weakened or back? Hi-fi easily undoes what lo-fi fixed.
2. **The direction.** Each screen follows the direction's rules written when the look & feel closed (`design-system/README.md`): the idea carries over, not only the colours.
3. **Hierarchy:** the most important thing is the most prominent (size, weight, position); one primary action per area; secondary information visibly quieter.
4. **Consistency:** the same thing looks and behaves the same everywhere (same component, same variant for the same role, same spacing between the same kinds of elements).
5. **Rhythm and alignment:** spacing from the scale, consistent edges, nothing "almost" aligned.
6. **One colour, one meaning:** colour carries meaning (status, action), not decoration, and no colour means two things.
7. **Numbers agree:** the same figure is the same on every screen that shows it, and totals add up.
8. **Charts** have axes, units and labels a person can read.
9. **Said once:** the same information is not shown twice on one screen.
10. **Deviations:** anything outside the design system is a mistake to fix or a need to add to the system (with docs). Never leave a one-off.
11. **Real content:** long names, empty and error states, many items; text that carries a consequence or legal content is never cut off.
12. **The smallest phone:** main actions and key content do not slide under the fold.

## Report
`reviews/<date>-ui-audit.md`, in this order: coverage `| Check | Result | What was looked at |`; not checked, and why; regression `| Earlier # | Holds / weakened / back | Screen |`; the five to fix first; findings `| # | Severity | Screen | Finding | Proposal | Decision |`. Severity: high (breaks understanding or the system), medium (inconsistent), low (polish). **Decision** stays empty for `design-decisions`. Audits of one round share one numbering (continue where the last ended). You write the report; Orbito records the decisions.
