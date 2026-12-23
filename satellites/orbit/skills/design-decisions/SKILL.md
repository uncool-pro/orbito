---
name: design-decisions
description: Orbito deciding with the person what happens to findings and proposed changes — every finding from the UX, UI and accessibility audits gets a decision (fix, defend with a reason, or ask), proposed changes to reviewed work become changes to approve (versions of the flow), and changes are reviewed with the client, before and after, until approved. Use when audit findings come back, when someone proposes a change to approved work, and at every "review with the client" step.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Design decisions

**Role:** Orbito (the lead), with the role that owns the work (the UX designer for paths and screens, the UI designer for the look and the design system) and the person. Auditors find, designers fix, **people decide** — this skill is where findings turn into decisions.

## Every finding gets a decision
Go through the findings table (`reviews/…`) with the owner of the work and mark each one:
- **Fix** — a real problem; the owner changes the screens (as a change to approve if the screens were already reviewed). A UI finding goes through `make-changes`, which decides whether the fix belongs to the screen or to the design system.
- **Defend** — the design is right for a reason the auditor did not know (a technical limit, a product decision, consistency elsewhere); write the reason next to the finding.
- **Ask** — it needs a human decision; put it to the person in plain words, with a recommendation.

The table's **Decision** column says when, per finding, with one line of why: **fix now**, **later** (what it waits for) or **won't** (the defence). A finding put to the person stays open until they answer; a recommendation is not a decision. Without the why, the next audit cannot tell a choice from an omission.

The person has the final word. Record each decision in the findings table and the important ones in `.orbito/process.md` (date, what, who, why).

## Proposing a change to reviewed work
Make a **change to approve**: a version of the flow (`orbito-workspace`, "Changing reviewed work"; `approve-change` says how it is written so the board can read it), write what changed and why (a findings table in `reviews/` with numbers the screens refer to, or a one-line `note` on each screen) and present it. Nothing approved changes silently.

## Review with the client
Present the changes on the board, one decision at a time: in Latest a changed screen stands in the place of the one it replaces, framed in the accent colour and marked "In review", with a switcher above it to flip back to the approved one; **Compare** on the card opens the **review screen** of that change, which puts the approved screen and the new one side by side for a phone, or one at a time for a tablet or web screen (flipped with Before / After, ← → or Space), with what changed. Show the client the review screen, not the board, when they need to see the difference. Say what changed, why, what it costs. Collect what people accept and what they reject: they decide on the review screen (Approve change / Ask for changes) or tell you in the chat. After approval, `approve-change` brings the change into the approved project (one commit and a tag; the old screens stay in git, and "how it looked before" is read from there), the person can ask for notes for the tracker (`tracker-notes`: what was approved and what changed against the tickets), and the approval goes to the phase table in `.orbito/process.md`. Mark the step done under `## Process progress` there, with who approved and when (`- 6: done — approved by Anna, 2026-12-01`), and the next step current.
