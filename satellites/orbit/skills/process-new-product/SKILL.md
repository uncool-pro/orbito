---
name: process-new-product
description: Orbito's full design process for a new product (greenfield) — user stories, information architecture, user flows, lo-fi wireframes, review with the client and notes for the tracker, look & feel, design system, hi-fi screens and audits — with who does each step and where the person decides. Use when the kickoff says the project is a new product, or when someone asks for "the whole process" or "where are we".
orbito-kind: process
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Process: new product

Run by **Orbito** (the lead). Each step names the role (agent) and the competence (skill) it uses, what it produces and the gate before the next step. The person can start anywhere and skip steps; Orbito says what an earlier step would have added (`orbito` → "Start from what exists").

## Steps
| # | Step | Role | Skill | Output | Gate |
|---|---|---|---|---|---|
| 1 | Kickoff and sources | orbito | project-kickoff | `.orbito/process.md`, `.orbito/sources.md` | person confirms the plan |
| 2 | Requirements | ux-designer | user-stories | what the person brought from the tracker, checked and completed as stories with acceptance criteria (in `requirements/` when the project keeps them) | stories ready (definition of ready) |
| 3 | Navigation and structure | ux-designer | information-architecture | `requirements/information-architecture.md` | UX audit (design-auditor) |
| 4 | Paths | ux-designer | user-flows | flows (happy, alternative, negative) built from the stories and linked to them; `requirements/coverage.md` | UX audit; gaps listed for the person and the product manager |
| 5 | Screens (lo-fi) | ux-designer | wireframes | lo-fi screens with real copy (`ux-writing`) | UX audit, `#/flows` clean |
| 6 | Review with the client | orbito | design-decisions | an approved version of the flows | **client and product manager approve** |
| 7 | Notes for the tracker | ux-designer | tracker-notes | what was approved and what changed against the tickets, as plain text to paste | the person takes it to the tracker, or skips |
| 8 | Visual direction | ui-designer | look-and-feel | five variants of one flow; after the choice only the chosen one stays | **client picks a direction**, agrees to remove the others |
| 9 | Design system | ui-designer | design-system | tokens, components, docs; `check:ds` clean | person approves the system |
| 10 | Screens (hi-fi) | ui-designer | hifi-screens | lo-fi screens migrated, new ones in hi-fi | — |
| 11 | Consistency | design-auditor | ui-audit | `reviews/…-ui-audit.md` | findings decided (`design-decisions`) |
| 12 | Accessibility | design-auditor | accessibility-audit | `reviews/…-accessibility.md` | high findings fixed |

## Notes
- After each round of fixes (from any step): what may the fixes have broken? A short mini audit of the new and changed screens and the paths through them, as `ux-audit` describes ("Three sizes"), before the next step or the client. Fixes nobody looked at are where new problems hide.
- From step 9 on, the UX designer builds new screens straight on the design system (hi-fi); the lo-fi kit is a temporary, earlier cost.
- Every change to approved screens is a change to approve (a version of the flow, `approve-change`); after approval, step 7 runs again for the features it touches.
- Steps 11–12 repeat after each larger batch of screens, not once at the end.
