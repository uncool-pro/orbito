---
name: ui-audit
description: UI audit of Orbito mockups after the screens are built — a checklist with coverage, not an impression, its checks questions with a scope rather than rules: regression of earlier fixes first, then the direction's rules, hierarchy, consistency, rhythm, one meaning per colour, parts on colour measured (text 4.5:1, edges and fills 3:1), messages, statuses and selection, nothing lost from lo-fi, each screen next to the references of its kind, numbers that agree across screens, charts, repeated information, real content and the smallest phone, each check saying what it looked at and what was not checked. A clean check:ds is the floor, not the bar. Use after a batch of screens is built, after a round of fixes, before showing screens to a client, or when someone asks to check whether screens are consistent.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# UI audit

**Role:** design auditor — the UI designer builds the design system and the screens, the auditor checks them with fresh eyes. Whoever built the screens does not audit them: their intentions fill the gaps they look at. The audit runs as the design auditor (an agent or a fresh session) on screenshots. The audit checks that what was built is built right, visually. It does not redesign flows and does not decide: the findings go to `design-decisions`.

## The machine is the floor
Run `npm run check:ds` and report its errors first. A clean result means the screens use the system; it does not mean they look right. It does not see: text cut off, colour pairs the tokens do not declare (`on`, `nonTextOn`), controls without names, colour pairs made when a component re-maps tokens (a dark band, an inverted card), fixed sizes (`width`, `height`, `minHeight`), anything in `design-system/variants/`, or lo-fi habits redone with new components. Those are for your eyes.

## Look at the screens running
Open each screen (`#/s/<code>`) on every viewport it declares, and every phone screen also at the smallest size (375×667), scrolled to the end. Put the screens of one flow side by side. Judge what you see, not the code.

## The checks
Each gets a result: **met**, **not met**, **n/a** or **not checked** (with why). They are questions to judge a screen by, not rules to enforce: the same check reads differently on a dense trading screen and a calm booking app, and a monochrome interface can hold its hierarchy without colour. When a check does not fit the product, it is n/a with one line on why. After the first audit, start with the regression.
1. **Regression.** Each earlier finding decided as "fix" (UX audits included): holds, weakened or back? Hi-fi easily undoes what lo-fi fixed.
2. **The direction.** Each screen follows the direction's rules written when the look & feel closed (`design-system/README.md`): the idea carries over, not only the colours.
3. **Hierarchy:** the most important thing is the most prominent (size, weight, position); one primary action per area; secondary information visibly quieter.
4. **Consistency:** the same thing looks and behaves the same everywhere (same component, same variant for the same role, same spacing between the same kinds of elements).
5. **Rhythm and alignment:** spacing from the scale, consistent edges, nothing "almost" aligned.
6. **One colour, one meaning:** colour carries meaning (status, action), not decoration, no colour means two things, and each means what people expect (green is never "paused", red never "done").
7. **Parts on colour:** every button, badge, icon and selected row that sits on something other than the page (a tinted message, a band, a selected row) still reads as what it is: a button as a button, a badge apart from its row, a selection apart from the statuses in it. Find the pairs the tokens do not declare (`on`, `nonTextOn`) and report them, so `npm run check:ds` measures them; the ratios themselves are the accessibility audit's.
8. **Messages, statuses and selection** look and behave as in `messages-and-states.md` (in the `design-system` skill): a light tint with the meaning in the icon and the words, actions that stand out from the tint, an accent line that suits its shape, a selection that does not fight the statuses in it. Look at them once in greyscale too.
9. **Kept from lo-fi:** every piece of information and every action the screen had after its UX audit is still there, or a decision says why not.
10. **Next to its references:** put the screen beside the references of its kind of screen (the look & feel's readings in `reviews/`) at the same size: does its density, alignment and type hold up next to theirs, and are its patterns today's patterns of the platform? A screen that only repaints the lo-fi layout shows here.
11. **Numbers agree:** the same figure is the same on every screen that shows it, and totals add up.
12. **Charts** have axes, units and labels a person can read.
13. **Said once:** the same information is not shown twice on one screen.
14. **Deviations:** anything outside the design system is a mistake to fix or a need to add to the system (with docs). Never leave a one-off.
15. **Real content:** long names, empty and error states, many items; text that carries a consequence or legal content is never cut off.
16. **The smallest phone:** main actions and key content do not slide under the fold.

## Report
`reviews/<date>-ui-audit.md`, in this order: coverage `| Check | Result | What was looked at |`; not checked, and why; regression `| Earlier # | Holds / weakened / back | Screen |`; the five to fix first; findings `| # | Severity | Screen | Finding | Proposal | Decision |`. Severity: high (breaks understanding or the system), medium (inconsistent), low (polish). **Decision** stays empty for `design-decisions`. Audits of one round share one numbering (continue where the last ended). You write the report; Orbito records the decisions.
