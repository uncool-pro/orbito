---
name: dev-handoff
description: How a developer or tester reads a screen in Orbito as a hand-over — the screen's code file, the design-system components and tokens it uses, the stories linked to it — and how to report a mismatch as a comment. Use when someone is about to build or test a screen, asks "what does this screen need?" or "does this match the stories?", or finds that the screen and the stories disagree.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Dev hand-over

**Role:** whoever builds or tests from the mockups (a developer, a tester). **Comes after:** an approved screen. **Does not change:** the screens. This skill reads them and reports; changing a screen is the designer's work.

**Goal:** know exactly what a screen asks for before building it, and say precisely where it and the stories disagree.

## Reading a screen
1. **The code.** The screen is one file, `screens/**/<id>.screen.tsx`; its `meta` holds the code (`defineScreen({ code, title, viewport, back, requirements })`). Flows that use it are in `flows/*.flow.ts`.
2. **What it is made of.** It imports only from `design-system`: list those components (each has a `<Name>.docs.tsx` with its variants and states) and the tokens they use in `design-system/tokens.json`. A value in a screen that is not a token is a bug in the mockup, not a thing to copy.
3. **What it must do.** `meta.requirements` links the stories (`requirements/*.md`) with their acceptance criteria. Read each criterion against what the screen shows and where its links lead.
4. **What is drawn, not real.** Data is fictional and interactions are clickable sketches: take the behaviour from the stories, not from how the sketch happens to work.

## Reporting a mismatch
A criterion the screen does not meet, a state with no screen, a component the design system lacks, a story nobody linked: write it as a comment on that screen (`comments/<screen-id>/<comment-id>.md`, one file per comment: front matter `status: open`, `author`, `created`, then the text), or add it on the board. One thing per comment, saying what you saw, which story or component it concerns and what you expected. Never edit the screen or another person's comment.

## Checks
- Could someone who has not seen the board build the screen from your comment alone?
- Did you name the story (or component) instead of paraphrasing it?
- Is it a mismatch (the screen contradicts a story) or a question (the story is silent)? Mark questions as questions.

## Example (fictional)
Story "Reset password" says the link expires in 15 minutes and the screen `AU-04` says "Link sent". Comment: "AU-04 does not say the link expires (story *Reset password*, criterion 3). Expected: one line under the confirmation. State 'link expired' has no screen."
