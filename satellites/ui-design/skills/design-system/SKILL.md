---
name: design-system
description: Building and keeping the project design system in Orbito — tokens with usage notes, components by atomic level with docs and variants, building a system from scratch out of an approved look & feel and the direction's rules, importing an existing system from code or a design tool, replacing the lo-fi kit with the project's components, and passing npm run check:ds, which is the floor, not the bar. Use when a look & feel is approved and there is no system yet, when a team brings existing components or brand files, when a screen needs a component that does not exist, or when check:ds reports problems.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# Design system

The design system is where every visual decision lives. Screens only combine its components; they never style things themselves. The UI designer owns it; the UX designer adds to it following these rules when a screen needs something new.

## Sources, in order of trust
1. Code of existing components (any technology: React, React Native, Vue, Flutter…) — exact values.
2. Design-tool files (Figma variables and components, through a connector if available).
3. Brand guidelines, the approved look & feel.
4. Screenshots — last resort, values are estimates and must be marked as such.

## Building it
1. **Inventory first.** List everything the source has: colours, type styles, spacing, radius, elevation, motion, components and their variants. Keep the list; report what is not done yet at the end.
2. **Tokens** in `design-system/tokens.json`: groups of `{ name, value, usage }`; text colours list the backgrounds they sit on (`on`) so contrast is checked; exact values, never "close enough". Every token says when to use it.
3. **Components** by level: atoms (from tokens) → molecules (from atoms) → organisms (from molecules) → templates (page layouts). A component never imports from a higher level. Same names and props as the lo-fi kit where the role is the same, so screens keep compiling; that carries the colours, not the idea, so the components the direction needs are built too (see "Building one from scratch").
4. **Docs** next to every component (`<Name>.docs.tsx`): what it is for, do / don't, and every variant and state it has.
5. **Export** from `design-system/index.ts`. Run `npm run check:ds` until it reports 0 errors and 0 warnings; check the catalog at `#/ds`.

## Building one from scratch
For a project with no system to import: the direction is approved (`look-and-feel` closed, the choice and its idea sentence in `.orbito/process.md`), and what exists is the neutral base kit every project starts with. If there is no approved direction, stop and say so: build the look first, or ask whether the neutral kit with the team's colours is enough. Do not invent a style while building the system.

Work in this order, and run `npm run check:ds` after every step, not at the end. The details of each step, with what to decide and the checks, are in `references/from-scratch.md`.
1. **Start from the direction's rules** at the top of `design-system/README.md` (written when the look & feel closed: what makes it this look, how it shows on the kinds of screens the variants did not draw, the meaning of the main motif). Missing? Write them now with the person. Under them, a few lines on how the idea turns into colour, type, shape, space, elevation and motion. This is the why; the tokens are the what. Without it the next person guesses, and the screens get the colours without the idea.
2. **Tokens (foundations), group by group:** colour with roles and contrast, then type scale, spacing, radius, elevation, motion. Start from the base kit's token names and change their values, then add what the direction needs: the components of the kit already read those names, so the whole kit takes on the new look at once. Every token has a `usage`; text colours list their backgrounds (`on`). Run the check: contrast comes first, before any component.
3. **Atoms** from tokens only (text, icon, button, field parts, badge, avatar, divider, switch). Restyle those the kit has; add only what the first screens need. **Build first the components the idea needs** (the ones the chosen variant showed that the kit does not have): restyling the kit alone gives the old layout in new colours.
4. **Molecules** from atoms (list item, card, chip, field with label, banner (see `references/messages-and-states.md`), empty state), then **organisms** from molecules (app bar, tab bar, sheet, navigation, table), then **templates** when screens start to repeat one layout.
5. **Docs with each component, not after the whole system:** `<Name>.docs.tsx` with the description, do / don't and every variant and state (default, pressed, selected, disabled, loading, error, empty, the longest real label). Give a rendering a `state` (`state: 'Disabled'`) and the catalog draws the component as a grid, variants as rows and states as columns; leave `state` out when a component has none. Look at it in the catalog (`#/ds`).
6. **Prove it on real screens.** Put 3–5 key screens on the system (the look & feel's, then the kinds it did not show: a form, an error, a dialog): `hifi-screens` migrates them. Every hole you find is a component or variant to add now, never a style in a screen.
7. **Hand over:** list what exists (tokens, components by level), what is deliberately not built yet, and ask for the person's approval of the system on those migrated screens, not on the catalog alone (it is a gate in the processes).

Build only what screens need or will certainly need; an unused component is still a component to keep true. Do not build the whole catalogue of a big system up front.

### Growing it later
- A new need → check the catalog first (`Adding a component later`): a variant of what exists is usually enough.
- A change to what exists, or a bug found on a screen → `make-changes` decides whether it is the system's or the screen's; a system change updates the tokens or component, its docs, and every place that uses it.
- Add tokens, never raw values; retire a token only after searching the design system and the screens for `var(--name)` and finding no use (`npm run check:ds` reports a token that is used but does not exist, and a component nothing uses).
- Re-run the quality bar below when the direction changes; a changed direction is a new `look-and-feel`, not a patch.
- Groups are optional. When the person asks for them (pages like `Buttons`, `Forms`, `Navigation`, as in a Figma library), add `group: '<Name>'` to each component's `defineDocs({ … })`: the catalog then lists components under their groups. The level folders stay as they are; do not add groups unasked.

## Importing from another technology
Rebuild components in the project's mockup stack (React + TypeScript + tokens), keeping names, variants, states and values. Write a mapping table (source component → Orbito component → differences) in `design-system/import-log.md`. Do not wrap the original code.

## Replacing the lo-fi kit
After the look & feel is approved, replace kit components one by one under the same names; `npm run check:ds` and the catalog show where each is used, so you can check the affected screens on the board. The components the UX designer added to the kit in lo-fi are on a list in `.orbito/process.md`: each one is taken into the system, merged with an existing one, or dropped, and said so. Note progress there too.

Changes requested while designing screens come here first: a screen never carries its own version of a component (see `hifi-screens`, "Every visual change lands in the design system"); a deliberate one-off is marked `// ds-exception: <why>` and stays visible in Health. A change someone asks for on a screen or in a comment, where it is not yet clear whether the fix belongs to the screen or to the system, goes through `make-changes`.

## Adding a component later
Check the catalog first — most needs are a variant of something that exists. If it is new: right level, tokens only, docs with variants, then use it in the screen.

## Quality bar
- No raw values outside `tokens.json`; contrast passes WCAG AA for every declared text/background pair, including the pairs a component makes when it re-maps tokens (a dark band, an inverted card): declare them in `on` so the check sees them.
- Parts people need to see a control or a state (a field's edge, the mark of a selection, a focus ring, an icon that carries meaning) reach 3:1 against every background they sit on (WCAG 1.4.11): declare them in `nonTextOn`. A button's fill inside a tinted message is not a WCAG requirement, but it must still read as a button: declare it too. The pairs that fail are the ones off white.
- Messages (banner, inline, toast), badges and selection follow `references/messages-and-states.md`: a light tint with the meaning in the icon and the words, actions that stand out from the tint, a selection that does not compete with the statuses inside it.
- A clean `npm run check:ds` is the floor, not the bar. It sees only the pairs the tokens declare (`on`, `nonTextOn`); it does not see text cut off, undeclared pairs, controls without names, fixed sizes (`width`, `height`, `minHeight`) or `design-system/variants/`: look at the catalog and the screens for those.
- Focus is a token and every interactive component shows it.
- Components cut text only where the full value is shown elsewhere (a name in a list that opens its detail); text that carries a consequence or legal content wraps, never ends in "…".
- Visual hierarchy is built into the scale: sizes and weights step clearly; the most important text is the largest and heaviest.
- Every component in the catalog has a description, guidelines and all its variants.
