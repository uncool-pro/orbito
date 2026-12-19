---
name: ux-audit
description: UX audit of Orbito mockups by the design auditor, with fresh eyes — a checklist with coverage, not an opinion: the client's hard requirements, the result of every path, one consistent data story, dead controls, defaults, true words, first entry, back and exit, irreversible actions and more, each check saying what it looked at, what it found and what was not checked. A full audit after every UX stage, a short mini audit of the new and changed screens after every round of fixes, and a regression section on what earlier fixes may have broken. Use after each UX stage, after every round of fixes, before showing screens to anyone, in the rapid-prototype loop, or when someone asks "does this make sense?".
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# UX audit

**Role:** design auditor — never the UX designer who built the work: nobody audits their own work well. **Comes after:** each UX stage (information architecture, user flows, wireframes), every round of fixes and, in a redesign, the rebuilt current state. **Hands over to:** `design-decisions` (what to do with each finding), then the UX designer fixes.

An audit is a checklist, not an impression. Each check says what it looked at, how, and what it found; whatever was not looked at is said, never implied. The audit finds; it does not redesign and does not decide.

## Three sizes
- **Full audit** after a UX stage: every check below.
- **Mini audit** after every round of fixes, and before a change goes to the client: only the new and changed screens and every path that passes through them, walked once in the prototype, with checks 2–8 and the regression. Fixes made without a mini audit are where most new problems hide.
- **Regression**, at the start of every audit after the first: each earlier finding decided as "fix" — does it hold, has it weakened, has it come back? A later stage (fixes, hi-fi) easily undoes what an earlier one fixed.

## Before the checks
- **The client's words, not only the stories.** List the hard requirements ("must never get lost", "with one hand", "works offline") and the user groups from the sources (`raw/`, `.orbito/sources.md`; in pre-sales, the call notes). Stories often drop them on the way.
- **Personas.** No personas in the project? One line per group from the brief: who, on which device, at what moment, what they worry about.
- **Look at it running.** Walk paths in the prototype (`#/s/<code>`, or ▶ above a screen on the board), not in the code. Put the screens of one flow side by side and scroll each to the end: inconsistencies show only next to each other. Each check below says whether it needs the walk.
- **Tools first where they see:** `npm run check:flows` and "Notes for your AI" on the Flows view (`#/flows`: dead ends, unreachable screens, "Clicking through"). `check:ds` is for the UI and accessibility audits, not this one.

## The checks
Each gets a result: **met**, **not met**, **n/a** or **not checked** (with why).

1. **Client requirements.** Every hard requirement and every user group has a path. Evidence: requirement → flow, or "none".
2. **Result of every path** (walk). The last screen of each path shows the action worked, or why not. A path that ends on its first screen still in its "before" state shows nothing.
3. **One data story** (side by side). The same person, item, amounts and dates from the first screen to the last; totals add up.
4. **Dead controls** (walk). Everything that looks clickable leads somewhere, or the spec says why not ("outside the mockup", "not designed yet: REQ-19"). The tools do not see these: click each one.
5. **Reachable and leavable.** Every screen can be reached and left (`check:flows`, "Clicking through").
6. **States that must be drawn.** A blocking error, the result of an action, the everyday view and the moments with money, health or personal data are drawn; the rest are on the screen spec's "not drawn" list.
7. **Defaults** (walk). Nothing preselected where money or consent is at stake; a choice screen also exists with nothing chosen; a static screen after a choice does not read as the default.
8. **True words.** Headings and buttons say only what the system does or will do; every promise has a screen or a story; glossary terms keep their meaning (`ux-writing`).
9. **Words at the point of decision.** Read only a button and what surrounds it, as someone new to the trade or reading in a second language: is the consequence clear (cost, what happens next)?
10. **First entry and coming back** (walk). Each group has a way from an invitation or sign-up to the first value, and a way back later; or the board says it is out of scope.
11. **Situation of use** (walk). On the smallest phone (375×667) the main action and the key content are visible without scrolling and within reach the situation needs (one hand, at arm's length, in a hurry). Where something sits belongs here when it decides whether the person finds or reaches it; colour and spacing do not.
12. **Promises of the structure.** Sentences in the information architecture ("always one tap away") hold on the drawn screens: count the steps.
13. **Back and exit** (walk). Every screen has a defined way back; a screen with two entrances returns where the person came from; a task with its own exit has one.
14. **Acceptance criteria.** Each criterion has a drawn screen or state, criterion by criterion (not from the coverage table); nothing is designed that no story asks for.
15. **Irreversible actions and time limits.** Deleting, paying or locking has a confirmation or an undo; a time limit warns and loses nothing.
16. **Options are whole.** A change the client chooses between shows the whole option: everyday use, cost, the error path and every screen whose words change.
For a landing page add: **the first screen** says what it is, for whom and what to do next.

## Output
`reviews/<date>-ux-audit.md` (a mini audit: `<date>-ux-mini-audit.md`), in this order:
1. **Coverage:** `| Check | Result | What was looked at |`, one row per check, regression first.
2. **Not checked, and why.**
3. **Regression** (after the first audit): `| Earlier # | Holds / weakened / back | Screen |`.
4. **Fix first:** the five findings that matter most.
5. **Findings:** `| # | Severity | Screen | Finding | Proposal | Decision |`. Severity comes from the consequence: high when the person loses money, health, data or the thing they came for (a booking, a reservation), or gets stuck; medium for hesitation or an extra step; low for polish. Be specific: screen code, element, what goes wrong for whom. **Decision** stays empty: it is filled in `design-decisions`. Several audits in one round share one numbering (the next continues where the last ended), so a number points to one finding.
6. **Limits of the mockup** (fictional data, a step outside the prototype), apart, never as findings.

You write the report; Orbito records the decisions in `.orbito/process.md`. Visual consistency and the design system are `ui-audit`; contrast, focus and targets are `accessibility-audit`: one audit, one lens.
