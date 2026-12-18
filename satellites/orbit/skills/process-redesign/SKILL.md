---
name: process-redesign
description: Orbito's process for an existing product or page — audit what exists, extract requirements and the design system from it, agree a keep / fix / redo list with the person, then design only the changes as changes to approve (versions) next to the current state. Use when the person brings screens, an app, a page or a design system that already exists and wants it improved or redesigned.
orbito-kind: process
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Process: redesign (existing product or page)

Run by **Orbito** (the lead), following `orbito` → "Start from what exists". Nothing is designed from scratch that already works.

## Steps
| # | Step | Role | Skill | Output | Gate |
|---|---|---|---|---|---|
| 1 | Sort what the person brought | orbito | project-kickoff | `.orbito/sources.md` from `raw/` | person confirms the distribution |
| 2 | Requirements from what exists | ux-designer | user-stories | stories describing current behaviour | person confirms gaps |
| 3 | Design system from what exists | ui-designer | design-system | tokens and components rebuilt "as they are" | `check:ds` clean |
| 4 | Current screens rebuilt | ux-designer | wireframes | the current flows, as they are | — |
| 5 | Audit of the current state | design-auditor | ux-audit | findings on the current state (paths and words; then `ui-audit` for the look) | — |
| 6 | Accessibility of the current state | design-auditor | accessibility-audit | findings on the current state | — |
| 7 | Keep / fix / redo | orbito | design-decisions | a list per part, with reasons | **person approves the list** |
| 8 | Changes to paths | ux-designer | user-flows | changed flows as changes to approve | UX audit |
| 9 | Changed screens | ux-designer | wireframes | changed screens in changes to approve | UX audit |
| 10 | Review with the client | orbito | design-decisions | approved changes | **client and product manager approve** |
| 11 | Notes for the tracker | ux-designer | tracker-notes | what was approved and what changed against the tickets, as plain text to paste | the person takes it to the tracker, or skips |

## Notes
- The current state stays on the board as the original; every change is a version waiting for approval, shown in the place of the screen it replaces (no separate lane): while it is open the approved and the new screen both exist, and a switcher above the card flips between them, so people compare before and after in the board's Latest view, or with the client on the review screen (**Compare** on the card); when it is approved, `approve-change` brings it in and git keeps the old screens.
- When the visual direction itself changes, insert `look-and-feel` (ui-designer) before step 9 and `hifi-screens` after it.
