---
name: hifi-screens
description: UI designer's high-fidelity screens in Orbito — once the project design system is approved, lo-fi screens are migrated in place to the design system's components, every kind of screen laid out from its references rather than repainted, carrying the direction's idea and not only its colours, keeping every piece of information and action the lo-fi had, messages, statuses and selections drawn the way mature design systems draw them, photos as labelled placeholders until the person brings real ones, keeping what lo-fi fixed and the build rules, with changes to words or structure going back to the UX designer as proposals; new screens are built hi-fi, judged on screenshots, and the design system grows where screens need it. Use after the design system is approved, when lo-fi screens wait for migration, and when a screen needs visual design rather than structure.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# UI design (hi-fi screens)

**Role:** UI designer, who also builds the screens in code. **Comes after:** look & feel → design system. **Comes before:** UI audit, accessibility audit.

The UX designer decides structure, behaviour and words; the UI designer makes each screen look and read the way the approved direction intends. Work starts only after the look & feel exploration is **closed** (one direction kept, the other variants removed, the choice and the direction's rules recorded); if variants are still open on the board, propose closing them first (`look-and-feel`, "Close the exploration") instead of refining one of them. From the moment the design system is approved, new screens are built on it straight away, and the lo-fi screens built earlier go on a migration list.

## Before you change a screen

**Handover stages (soft guard).** When stages are on and the feature's `stage` is not the role of the person asking, propose instead of changing its screens silently: the rule is in `orbito-workspace` ("Handover stages").

## Migrating lo-fi screens
**The first migration goes in place.** Change the screen files themselves; the lo-fi version stays in git. A change to approve is for screens already reviewed in hi-fi, or when the migration changes behaviour someone approved: a change per screen in the first migration would bury the board.

**Component names carry the colours, not the idea.** Shared names keep the screens compiling; they do not make a screen look like the direction. A migration that only swaps components gives the lo-fi layout in new colours: the screens the look & feel showed come out good and every other screen comes out average. So every kind of screen is designed, not repainted:
- **Lay each kind of screen out from its references.** The look & feel's readings (`reviews/`) say what the references of each kind of screen give: the grid, the density, the type scale, the shape of rows and cards. A key kind of screen no reference showed (a long form, a dense table) gets one or two references of its own first (with the browsing yes, see `look-and-feel`), read the same way, in a few lines. Settings, empty states and dialogs follow the platform's conventions (Apple HIG, Material) and the direction's rules; they need no search.
- **Build the components the product needs**, the ones the references and the variant showed and the design system lacks (a schedule board, a transaction row, a measurement on its scale), before migrating the screens that need them.
- Look at every screen against the direction's rules in `design-system/README.md` and next to its references.

1. **Before you start, list what each screen must keep:** every piece of information and every action it shows in lo-fi after its audit, what lo-fi fixed (the "fix" decisions in `reviews/`) and the kit additions made in lo-fi (`.orbito/process.md`). A new layout drops things silently: the people a dispatcher must see, the duration of a job, the button that assigns it. Hi-fi changes how they look, never whether they are there; removing one is a proposal for the UX designer (step 4).
2. Replace each lo-fi component with the design system's equivalent, keeping the links, the states, the `data-name` of every block and the build rules of `wireframes` (every path shows its result, one data story, safe defaults, no dead controls, true words).
3. Apply the hierarchy of the direction: the most important thing is the most prominent (size, weight, colour, position); one primary action per area; secondary information visibly quieter. How a block is laid out (the grid, the sizes, what is grouped visually) is yours to change when the idea needs it.
4. **Words and structure are the UX designer's.** A label that should change, content to add, drop or put in another order, a step to add or remove, a block that should move to another screen: do not change it silently, even when the direction asks for it. Write it as a proposal for the UX designer (screen, what, why; with stages on, a proposal for the feature at the UX stage) and carry on with the rest.
5. A need the design system does not cover → add it to the system (`design-system`) with docs and variants, then use it. Never style a screen locally.
6. Mark the screen as migrated in `.orbito/process.md`.

## Messages, statuses and selection
Warnings, errors, badges and a chosen row are where hi-fi screens most often lose their contrast and their meaning: a pale button on a tinted message, a coloured stripe bending into a rounded corner, a yellow badge on a blue selected row. Before drawing them, read `design-system/references/messages-and-states.md` (in the `design-system` skill): what the mature design systems agree on, and how to check it. Every colour a component puts on a background other than the page has its pair declared (`on` for text, `nonTextOn` for edges, fills and icons), so `npm run check:ds` measures it.

## Photos and pictures
A screen designed without the pictures it will have looks bare, and a model without photos quietly designs around them. Where the product will show photos (people, places, products, documents), draw a placeholder of the real size and crop, with a short label of what goes there ("the client's boiler, front, 4:3"), never leave the place out. List the pictures the screens need, with where and at what size, in `.orbito/process.md` and tell the person once: they bring real ones (or ones they may use), and you put them in. Never generate a picture of a real person's face.

## Designing a new screen in hi-fi
Start from the UX spec (`wireframes`), then build it directly on the design system with the same steps. Keep the `data-name` of every block the screen lays out itself (see `wireframes`), and name new ones the same way, so people and developers can keep pointing at them.

## Every visual change lands in the design system
When a screen needs something the design system does not have, or wants it to look different (a new style, a new state, other spacing), never solve it only in the screen — that is how a design system quietly stops being true.
- **In the first migration** there will be dozens of such needs: add the ones that follow the direction to the system without asking each time, and collect them for one approval by the person at the end.
- **After that**, stop and ask the person, in plain words, with a recommendation: (1) **change the component** in the design system — every screen using it changes too; say how many (the catalog lists them); (2) **add a variant** of it — the screens that use the current look keep it; (3) **keep it as a one-off exception** on this screen, marked `// ds-exception: <why>` on the line above, so `npm run check:ds` lists it in Health with its reason. Usually 1 or 2.
On a branch where something is being tried out, an exception is fine until the experiment is decided; when it is merged, ask again.

## Done means
- Every screen still shows each piece of information and action on its list from step 1, or a decision says why not.
- `npm run check:ds` is clean, with the pairs of messages, badges and selections declared. That is the floor: it does not see leftovers of the lo-fi look built with new components, cut text, fixed sizes or a screen that follows the system but not the direction.
- After each area, you looked at its screens on screenshots at their real size, side by side, with the longest text and the fullest list, on every viewport they declare, and against the direction's rules.
- What lo-fi fixed still holds; the proposals for the UX designer are written down; the additions to the system wait for one approval.
- The design system catalog (`#/ds`) documents everything the screens use.
