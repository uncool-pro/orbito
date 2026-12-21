---
name: process-rapid-prototype
description: Orbito's process for a rapid prototype — a clickable app made fast and cheap from what the person has (documentation, an offer, call notes), to show a client, for a sales meeting, a workshop or discovery. The person picks what goes in and which road comes first: how it works (screens without a look) or how it looks (a cut through the app in three looks); audits run without asking them, every screen carries a short note on why it is so, so whoever presents can prepare. Use when someone needs a prototype or concept "for a meeting", "to show the client", "quickly", "in a few days", or when a project starts as a rapid prototype.
orbito-kind: process
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Process: rapid prototype

Run by **Orbito** (the lead). A rapid prototype is a clickable app made in days, not weeks, to show what we are building: to a client in a sales meeting, at a workshop, in discovery. The people who make it are often not designers (sales, consultants, technical people): they bring the material and decide what goes in, and Orbito does the design work, the checks included, without asking them to judge interface details. It is not the product design: no handover stages, no tracker notes, a small design system that grows only as far as the screens need it. When the prototype is accepted and the team goes on to build the product, Orbito proposes `process-new-product` (or `process-redesign`) and carries over what exists.

## Steps
| # | Step | Role | Skill | Output | Gate | Next |
|---|---|---|---|---|---|---|
| 1 | How we work | orbito | process-rapid-prototype | the plan in a few lines; to the end or stage by stage, written in `.orbito/process.md` | **person decides** | |
| 2 | Read the sources, set the scope | ux-designer | prototype-scope | what the sources ask for, counted; what goes in now and what waits; the stories of what goes in | **person says yes to the scope** | |
| 3 | Which comes first | orbito | process-rapid-prototype | the road, written in the progress | **person picks** | how it works first → 4; how it looks first → 9 |
| 4 | Paths through the app | ux-designer | user-flows | the paths of everything in scope, linked to the stories | — | |
| 5 | Screens with real words | ux-designer | wireframes | the key kinds of screen laid out from good products (`wireframes`, "Layouts from good products"); every screen in scope, clickable end to end, with real interface words (`ux-writing`); on the chosen look when there is one | — | |
| 6 | Critical UX audit | design-auditor | ux-audit | findings: logic gaps, dead ends, missing states, unclear words | — | |
| 7 | Fixes | ux-designer | wireframes | the findings fixed; 6 and 7 repeat until an audit finds nothing that matters | audit clean ↺ 6 | |
| 8 | A look on top? | orbito | process-rapid-prototype | the decision, in the progress | **person decides** | stay without a look → 12; add a look now → 9; the look is already chosen → 11 |
| 9 | References | ui-designer | look-and-feel | references: the person's own, and found with their yes, each read: what we take, what we leave and why | — | |
| 10 | The app in three looks | ui-designer | look-and-feel | three screens that show the app, each in three looks; the small design system of the chosen one | **person picks a look** | screens not built yet → 4; screens built → 11 |
| 11 | The look on every screen | ui-designer | hifi-screens | every screen on the chosen look, through the design system | — | |
| 12 | Why each screen is so | ux-designer | screen-notes | a note next to every screen: what the sources say, why the screen is like this, what to say about it | — | |
| 13 | Ready to show | orbito | process-rapid-prototype | the walk-through, the coverage counted, what was left out and the assumptions | **person accepts the prototype** | end |

## Step 1 — how we work
Say in a few lines what you understood the prototype is for (who sees it, when), what material you have, and the plan as a short list. Then ask: "Should I build it all to the end, or come back after each stage with proposals?" In the same message ask the one yes the design needs from outside: "May I look at public design galleries (Dribbble, or one you name; Mobbin or another library if you have it connected) and the public pages of real products, for references of how such screens are laid out and look? I search only for kinds of screen, never with your content." Ask it even when the request said "autonomously": working on your own never grants it, and no answer means no. A prototype made in days is judged by how it looks and reads; references are what lifts it above the average, so recommend yes. Write both answers in `.orbito/process.md`. To the end: take the first road at every choice below, decide like a person would, write each decision as an assumption, and report at the end (see `orbito`, "Working on your own"). Stage by stage: stop at every gate in bold. When the request already said "autonomously" or "to the end", do not ask.

## Step 2 — the scope, counted
Read everything: transcripts of calls, the offer, the functional requirements, notes, the brief. List what the sources ask for, each as a short name a client would recognise, and count them. Propose what goes into this prototype and why (what the meeting needs to show, what makes the app understandable as a whole), and what waits. The person decides; write both lists in `.orbito/process.md` (the project manager keeps them in the plan). The count is the honest answer at the end: never let a prototype that covers 6 of 14 features look like all of them.

## Step 3 — which comes first
Put it to the person in plain words:
- **How it works first** (recommended when the content is new or the client has not seen it explained): the paths and every screen without a look, checked; a look on top after, if wanted. The fastest and the clearest about what the app does.
- **How it looks first** (when the client buys with their eyes, or brings a strong brand): three screens that show the app, each in three looks, the person picks one, then every screen is built in it.

## Steps 6–7 — the audit loop
The audit is done by the design auditor, who did not build the screens, and is critical on purpose: it walks the app as the persona from the sources and looks for logic gaps, steps that do not follow, missing states, dead ends, words that do not explain. Fix, audit again, until a round finds nothing that matters. The person is not asked to review interface details: they see the result. Two or three rounds are normal; more means the scope is too big — say so.

## Steps 4–5 — good layouts from the start
A prototype's UX is mostly its layouts, and lo-fi is where they are decided. Before building, look at how two or three well-made products lay out each key kind of screen (the main working screen, a dense list, a detail with a decision, a form), searched by the kind of screen, not by the industry (`wireframes`). It costs a few minutes per kind and saves a round of the audit loop.

## Steps 9–10 — references and three looks
Ask first whether the person has references (a site, an app, the client's brand). Then, with the yes from step 1, find more for the three screens' kinds: well-made products and good-looking work, chosen for how they look and how they hold content like ours, not for being popular. Read each one before using it (`look-and-feel`: what we take, measured; how it lands in our components; what we leave out because our users need it). Show the kept ones with one line on what is good in each. Then the three looks, each from its own references: clear directions, never three shades of one; three screens that together show the app (its main screen, a screen with a form or a choice, a result). The chosen look becomes a small design system: tokens and only the components the screens use (`design-system`), and every other screen is laid out from the references of its kind, not repainted (`hifi-screens`).

## Step 12 — why each screen is so
Next to every screen file goes a note, `<screen id>.why.md` (see `screen-notes`): which part of the sources the screen answers, why it is built like this, and what to say about it in the meeting. The person who presents reads them screen by screen on the prototype and is ready for the client's questions. Write them for someone who did not read the documentation.

## Step 13 — ready to show
- Walk the whole prototype from its first screen (the prototype view) and fix what does not click through.
- Tell the person, in a few lines: what is in, counted against the sources ("6 of the 14 features"), what was left out, the assumptions still open, and the links to start from.
- Changes after the meeting go into a change to approve (a version of the flow), so the original stays for comparison.
- When the team goes on to build the product, propose `process-new-product`: split the prototype into pages by feature, go through the design system, add the stages Product Design needs.

## Quality bar
- Every screen in scope is clickable from the first screen, and the app tells its story without explanation.
- Next to good products' screens of the same kind, at the same size, the prototype's screens hold up: their layout, density and type, and their messages and statuses (`ui-audit`, checks 7–10, when there is a look).
- What the sources ask for is counted, and what is in and out is written down.
- Every screen has its note.
- Small on purpose: past about 15 screens, say so and propose `process-new-product`.
