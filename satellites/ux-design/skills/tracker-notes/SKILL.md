---
name: tracker-notes
description: Plain notes for the team's tracker (Jira or similar), written from what the project shows. On request, describes a feature or some screens from the current code (what the person can do, the states, the rules the mockups show) ready to paste into a ticket, and, when the person gives the ticket text or Claude can read it through a connector the person set up, lists what changed against the ticket. Never syncs anything by itself. Use when someone asks for a description for a ticket, what changed against a story, or notes for developers and testers after an approval.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Tracker notes

**Role:** UX designer. **Triggered by:** a request from the person, often after they approve a flow or screens (`design-decisions`). **Comes before:** development and testing.

Requirements live in the team's tracker, where the product manager keeps working; Orbito does not replace it. Developers and testers read the ticket, not the board, so when a design is approved the ticket should say what was approved. This skill writes that as plain text for the person to paste. Nothing is synced automatically, in either direction.

## A description for a ticket
When asked, for a feature (a flow) or for chosen screens:
1. **Read the current code**: the screens, their states (empty, loading, error, filled, and whatever else the screen has), the flow and its paths, where each link leads, the words on the screens. Describe only what the code shows; where it is silent, say "not shown in the mockups" instead of guessing a rule.
2. **Write plain text, ready to paste** (no table, no Orbito markup):
   - what the person can do, one line per action, in their words;
   - the states, and what each one shows;
   - the rules the mockups show (limits, order, what is disabled when, what happens after an error);
   - what is not drawn, as open questions for the product manager;
   - the screen codes (for example `PL-04`) so people can find each screen on the board.
3. **Say what it is built on**: mockups, so interactions are drawn and the data is made up.
4. Give the text in the reply, short enough to paste; save it to a file only where the person says.

## What changed against the ticket
When the person pastes the ticket's text, or Claude can read it through a connector the person set up (below):
1. **Compare** the ticket's story and acceptance criteria with the approved screens, and with the stories linked to them (`requirements` on the flow, `meta.requirements` on the screens, and `requirements/` when the project keeps it). Also look for screens with no ticket and tickets with no screen.
2. **Show the differences in plain words**, one line each: "the ticket says notifications are grouped by app section; the approved screens group them by what they ask of you".
3. **Offer replacement text for the ticket** that matches the approved screens, for the person to paste. Never decide silently which side is right: the approved mockups show what the design team chose, the ticket is the product manager's, and the person settles it with them.
4. If the project keeps `requirements/` and the person says to update it, update the stories and add a history line (date, what changed, who approved).
5. When a process is running, note in `.orbito/process.md` that notes were written (date, feature).

## Before a review
Also on request, before a client review: every approved screen belongs to a story or ticket; no story contradicts its screens; every story in scope has a flow (`requirements/coverage.md` when the project keeps it); nothing changed after approval without a note about who asked for it. Report the gaps as a short list.

## The connector
A connector to the tracker is optional and sits on Claude's side. This skill works without one: the person pastes the ticket in, and pastes the notes out. Never ask for a connector as a step, and never set one up unless the person asks. When one exists, use it to read the ticket the person names. This skill never writes to the tracker on its own: if the person asks you to post a comment or change a ticket through their connector, show the exact text first and do it only after a yes.
