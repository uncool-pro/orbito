---
name: accessibility-audit
description: Accessibility audit (WCAG 2.2, target level AA) of Orbito mockups and the design system — contrast (re-mapped token pairs included), touch targets, names and roles, keyboard reach and visible focus, reading order, text alternatives, time limits, motion; measured on the rendered screens, never assumed from the design system, with coverage, what was not checked, and WCAG failures kept apart from the project's own rules. Mandatory before screens go to a client. Use after the UI audit, when the design system changes, or when someone asks about accessibility or WCAG.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Accessibility audit

Target: **WCAG 2.2 level AA**. Level A only when the product explicitly requires less, and that decision is written in `.orbito/process.md`. The UI designer designs for AA; this audit checks it independently, every time.

## Code is the floor; measure the rest
`npm run check:ds` (rule `contrast`) checks the pairs the tokens declare: 4.5:1 for text and 3:1 for large text (`on`), 3:1 for parts that are not text (`nonTextOn`: field edges, selection marks, focus, meaningful icons). A clean result covers only those pairs. It does not see pairs nobody declared (a component that re-maps tokens: a dark band, an inverted card, text on a photo; a field edge never listed), names, roles, focus order or sizes.

**Never assume the design system got it right.** Targets, names, roles and focus are measured on the rendered screens (`#/s/<code>`, every viewport the screen declares): measure with Alt (Option) held on the board or in the prototype, or in the browser's inspector. List the areas with re-mapped tokens and work out their pairs, or ask the UI designer to declare them in `on` so the code checks them.

## The checks, per screen
Each gets a result: **met**, **not met**, **n/a** or **not checked** (with why).
- **Perceivable:** every icon-only control has a name; images and media have a text alternative or are marked decorative; information is never carried by colour alone; the edges of fields and controls reach 3:1.
- **Operable:** every interactive element can be reached with the keyboard, in a sensible order, with a visible focus; targets at least 24×24 (WCAG 2.2 AA), and the project's own rule when it has one (often 44×44); destructive actions can be undone or are confirmed; nothing depends on a gesture without an alternative; a time limit can be extended, unless the limit is the service itself (a held seat, a timed slot) and running out loses nothing the person entered.
- **Understandable:** clear labels above fields; errors say what happened and how to fix it; consistent navigation and naming across screens.
- **Robust:** components use the right roles (button, link, tab, dialog, switch, checkbox).
- **Motion:** essential information is not only in animation; reduced motion is respected.

## Report
`reviews/<date>-accessibility.md`: coverage `| Check | Result | What was looked at |`; not checked, and why; after the first audit, regression of earlier "fix" findings (holds / weakened / back); then findings `| # | Severity | WCAG criterion or project rule | Screen | Finding | Fix | Decision |`. A WCAG AA failure and a breach of the project's own stricter rule are separate rows, never one. Severity: high (someone cannot use it), medium (harder than it should be), low (polish). **Decision** stays empty for `design-decisions`; audits of one round share one numbering. Findings in the design system are fixed there once; findings in screens get a change to approve.
