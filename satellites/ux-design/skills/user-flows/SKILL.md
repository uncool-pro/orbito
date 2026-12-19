---
name: user-flows
description: UX designer's user flows in Orbito — the path a person takes to get something done, drawn by UX (not taken from the story): happy path first, then alternative paths, then negative paths with errors and no dead ends; every path ends on a screen that shows its result, the first visit and the way back are paths too, and every hard requirement of the brief has a path; one goal per flow, built from the stories and linked to them both ways. Also how to declare the structure the flows diagram (#/flows) is drawn from — main path, states, branches, loops, ways out, layout hints — and keep it fresh with npm run check:flows. Use after the information architecture, whenever a story or task has to become a path, when screens change and the diagram may be stale, and when the flows diagram shows dead ends, unreachable screens or is hard to read.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# User flows

**Role:** UX designer. **Comes after:** information architecture (and the stories). **Comes before:** wireframes.

A flow is the path a person takes to get something done. It does not come from the story; the UX designer draws it and questions the story on the way ("what looks fine in a story often works badly on a screen"). In Orbito a flow is a list of screens in `flows/*.flow.ts` with a `path`, and the diagram at `#/flows` is drawn from that structure and the links in the screens (see "The flows diagram" below).

## Order
1. **Happy path** (`path: 'happy'`): the shortest sensible way to the goal when everything goes right. (With the person, call it the main path.)
2. **Alternative paths** (`path: 'alternative'`): other ways round and interruptions — entering from another place (a reminder, a link, another tab), skipping a step, coming back later, changing your mind. Ask: where else can the person be around this path, and which interactions take them out of it?
3. **Negative paths** (`path: 'negative'`): what happens when something fails — errors, no connection, no permission, empty data, timeouts, cancelling half way. Every negative path ends somewhere useful: retry, a way back, or a clear next step. No dead ends.

## Building them
- Start with a list of screen ids per flow; the screens come as wireframes.
- **Link the stories as you draw.** The stories (from `user-stories`: what the product manager brought, and `requirements/` when the project keeps it) are your input: draw each flow from the stories it delivers and attach them to the flow, `requirements: ['REQ-03', 'REQ-04']`. When the project keeps `requirements/`, write the flow back into each story (`Flows:` line in `requirements/<area>.md`).
- **Flag both directions**, for the person and the product manager: a story no flow delivers (not designed yet, or forgotten), and a flow or path no story asks for (often a good idea — then it becomes a new story, after the people decide). Negative paths need stories too: errors are behaviour; ask the person (and through them the product manager) for the missing criteria.
- When the project keeps `requirements/`, keep a coverage table in `requirements/coverage.md`: `| Story | Flows | Screens | Status |` (screens are added in `wireframes`).
- Links: `to` / `back` on design-system components; errors and automatic moves with `<Transition to on label />`, so negative paths are drawn too.
- Keep one goal per flow. If a flow needs "and also", it is two flows.
- **Every path ends with its result.** The last screen shows that the goal was reached (the reminder is set, the book is reserved for Friday) or why not. When the result is another look of an existing screen (the list, now with the new plant), it is a state of that step (`states`, `kind: 'other'`), never the same screen still in its "before" look.
- **The first visit and coming back.** For each user group, ask how they arrive the first time (an invitation, a sign-up, the first start with no data) and how they come back later. Paths that all start "signed in, with data" skip the moment people decide whether to stay. Out of scope? Say so in the feature's note on the board, not only in a file.
- **Hard requirements get a path.** What the brief insists on ("a booking must never get lost", "usable with one hand") has a path that shows it, or it is on the list of gaps for the person.
- **A fix that adds a path** (a new way round, a new error) is a separate, named change to approve, shown to the client as a path, not hidden among changed screens.

## The flows diagram
`#/flows` draws a page as a designer would: each feature a light field with a dark header card, screens as outlined cards with names, the main path in one row, states hanging under their step, dashed arrows between features, and one feature opened shows its loops and its ways out to other features. You give it **structure**, not coordinates; it lays the rest out. It is a view of the screens and links, never a separate drawing: nothing here is drawn by hand.

**What you declare in `flows/*.flow.ts` (all of it optional; an old project without it still renders):**
- **Main path.** Flows of one page that share a screen are drawn as one feature, each screen once. The first `happy` flow is the main row, in the order of `screens`. An `alternative` flow is a branch one row lower: it leaves the main row at the first screen it shares and rejoins at a later one it shares. A `negative` flow is an error branch (red, tag "Error") off the step it leaves from. Flows that share nothing stay separate features. So name the shared screens by their one id and let the flows overlap; do not copy a screen to "make a branch".
- **States.** A screen that is another look of a step (empty list, loading, offline) is a state of that step, not a step: `states: [{ screen: 'plant-list-empty', of: 'plant-list', kind: 'empty' }]` (`kind`: `empty`, `error` or `other`; it is the tag under the card). A state is drawn under its step, three to a row. List its screen in `screens` too only when people reach it like any other screen.
- **Loops and ways out** are not declared: they are the links the screens draw. A link back to an earlier step is a loop (a channel above the row, labelled, hidden on the page until the filter shows it); a link to a screen of another feature is an exit card ("Another feature · name") that opens that feature, and a dashed arrow between fields on the page. So draw every real interaction with `to` or `<Transition>` and label it with what the person does.
- **Layout hints, only when the default is unclear:** `layout: { wrap, statesPerRow, place: { '<screen id>': { col, row } } }` on a flow. `wrap` is the steps per row of the main path (default 6); `place` moves one screen to a column and row of the grid. Use them rarely; first shorten a label, merge two flows or split one. A hint that names a screen that is not there is flagged.

**Keep it fresh.** After you add, rename, split or delete a screen, or change a link, run `npm run check:flows` (`orbito check flows [--json]`; in Docker: `docker compose run --rm tools check flows`, see `orbito-workspace`). It warns about a flow that names a screen that no longer exists, a state of a screen that is not a step, a hint that points nowhere; and it fails when the layout is hard to read (cards on top of each other, an arrow through a card, labels colliding or squeezed). It checks the structure only: the links between screens are read by rendering the screens, which the command line does not do, so the arrows they make and their labels are checked on the board alone. The Flows view (`#/flows`) keeps them for you, folded at the bottom of its right panel as "Notes for your AI" with their number: the diagram's checks, then "Clicking through", then the links the diagram does not draw. The person does not review these; once the command is clean, ask them to press "Copy" on that line on each page, which gives you the list as plain text (each screen with its code, name and file name). "Clicking through" says whether the prototype can be clicked: flow steps with no link between their screens and screens nothing leads to, by flow. That is about the links in the mockups, not the diagram: close a real gap with a link where the click exists in the design, and never add a link only to quiet the list. A flow listed as "not connected to the app yet" is fine while it is designed on its own; link it in when the person says it belongs to the app. Fix the structure, not the symptom: shorten a label, hang a screen as a state, move a branch with one hint. An arrow's label is the text of the element that leads there (a big card: its first text); give it a short one with `label` on `<Link>` (`aria-label` on an element with `useLinkProps`), which wins over the text. Exit code 0 and no "Notes for your AI" on the Flows view are the goal before you show anyone.

## Principles
- **Think as the person using it.** Build a persona from the target group and walk the path in their shoes: what do they know at this point, what do they want next, what would make them stop.
- **Fewer steps, but not at any price.** Remove steps that add nothing; keep the ones that prevent mistakes or explain.
- **Destructive actions get a double confirmation** (an explicit confirm step, and a way back where possible).
- **The flow is a helper, the wireframes are the master.** Once screens exist the diagram follows them; never maintain a separate drawing.

## Checking (before showing anyone)
- Walk each path as the persona. Count the steps; question each one.
- `npm run check:flows` is clean, and in `#/flows`: no dead ends, no unreachable screens, no flow step without a link. Every path, alternative and negative ones included, ends on a screen that shows its result or joins the main path again.
- Each flow can be explained in one sentence, and every story in scope is attached to at least one flow.

## Pages
For a landing page the flow is a funnel of sections on one page, not a path between screens: see `process-landing-page` → "Funnel of sections".
