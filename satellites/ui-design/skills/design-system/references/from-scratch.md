# Building a design system from scratch: the details

Read with `SKILL.md` ("Building one from scratch"). It gives the order of work; this file says what to decide in each step and how to check it. It names no typefaces, colours or products: those come from the approved direction, never from a list here.

Orbito's convention, which every step follows: `design-system/tokens.json` with groups of `{ name, value, usage, on?, large?, nonTextOn? }` (each token becomes `--<name>`, `usage` is mandatory), components in `atoms/` → `molecules/` → `organisms/` → `templates/` (a component builds only on its own level or lower), a `<Name>.docs.tsx` next to each, everything exported from `design-system/index.ts`, screens importing from `design-system` only.

## Step 1. From direction to foundations
Write the derivation in a few lines at the top of `design-system/README.md`. For each foundation, one line: what the direction says, what it means for the tokens.
- **Idea sentence** ("the soil moisture scale becomes the colour system of every screen") → which tokens carry it (a colour scale, a status set, a shape).
- **Mood and density** (calm and airy, or dense and quick) → the spacing scale, type sizes, row heights.
- **Shape** (soft, sharp, mixed) → radius steps, border weight.
- **Depth** (flat, layered, glass) → elevation tokens, or none.
- **Movement** (still, gentle, expressive) → motion tokens.
What must stay as the brand fixes it (colours, fonts, logo) is copied exactly.

## Step 2. Tokens
Start from the base kit's names (`color-bg`, `color-surface`, `color-ink`, `color-accent`, `text-title`, `space-3`, `radius-md`, `shadow-raised`, `motion-base`…): change their values first. A kit component reads those names, so the new look arrives without touching components. Add a token only for a role the kit does not have.

**Colour, by role, not by hue.**
- Surfaces: background, surface, muted surface, line. Ink: main, muted. Accent: the accent, the ink on it, a soft tint for selected and secondary. Status: success, warning, danger, each with a soft background. A scrim for overlays.
- Decide how much of the surface each colour holds: a neutral ground, one accent, status colours used only for status. An accent in ten roles means nothing.
- Every text colour declares the backgrounds it sits on (`on`). The check enforces contrast: 4.5:1 for text, 3:1 for large text (mark such tokens `large: true`; large is 24 px or 18.66 px bold). Fix a failing pair by changing the colour, not by exempting it.
- Every colour that draws a part people need to see a control or a state (a field's edge, the mark of a selection, a focus ring, an icon that carries meaning) declares the backgrounds it sits on in `nonTextOn`: 3:1 against each (WCAG 1.4.11). WCAG does not ask it of a button that has a text label, but a button's fill inside a tinted message should still read as a button: declaring that pair too is a good habit, not a WCAG rule. List the real places, not only the page: a field on a band, a selected row's mark, a button on a tinted message. Those are the pairs that fail unseen, because each colour looks fine on white.
- Status never relies on colour alone: the components pair it with an icon or a word.
- Keep the number of colours small. A new colour needs a role no existing one fills.

**Type.**
- One typeface, rarely two; the token names it (`font-…`), `fonts.css` loads it, and the licence must allow web use.
- A scale of five to seven named steps (display, title, heading, body, label, caption), each a token with size, weight and line height. Steps differ visibly: neighbours that look the same are one step too many. Body text is comfortable to read on the smallest viewport the project declares.
- Name steps by role (`text-heading`), never by size (`text-16`): the size will change, the role will not.

**Space, radius, elevation, motion.**
- Space: one base unit and a short scale of multiples (the kit uses 4 px steps). Components and screens only ever use these steps. Related things sit closer than unrelated ones, so the scale needs enough small steps and a few large ones.
- Radius: two or three steps plus a pill. Same kind of element, same radius everywhere.
- Elevation: as many levels as there are real layers (resting, floating, overlay). If the direction is flat, say so in a `usage` note and keep one.
- Motion: two durations and one easing are enough for a mockup; the movement is drawn, not real. Respect reduced motion in components that animate.

Then run `npm run check:ds`: tokens first, with no component changed yet. Open `#/ds` and look at the colour, type and spacing previews.

## Step 3. Atoms, molecules, organisms
- **Restyle before you rebuild.** Most kit components need only new tokens. Change a component when its shape or behaviour must differ in this direction (a different button anatomy, a card without a border).
- **Build bottom-up, one level at a time.** Atoms use tokens only. A molecule is made of atoms (a list item: text, icon, avatar). An organism is made of molecules (a tab bar, a sheet). A template is a page layout that screens repeat. Never import upward.
- **Names and props:** keep the kit's names and props where the role is the same, so the lo-fi screens switch without edits. A new component gets an exported PascalCase name, unique across the system.
- **Behaviour is drawn:** links are declared on the component (`to`, `back`), never event handlers.
- **Sizes:** touch targets at least 44 px on mobile; check the smallest viewport.
- After each level: `npm run check:ds`.

## Step 4. Docs with every component
`<Name>.docs.tsx` with `defineDocs({ component, description, guidelines: { do, dont }, variants })`:
- **description:** what it is for and when to choose it over a neighbour, in one or two sentences.
- **do / don't:** the two or three rules that stop misuse ("one primary button per area", "no two primary buttons side by side").
- **variants:** every variant and every state the component has, not only the happy one: default, pressed, selected, disabled, loading, error, empty, and the longest real label (it must fit or truncate on purpose). A variant a component has but the docs do not show is a gap that `check:ds` reports as a missing variant.
- **group** (optional, only when the person asks for groups): `group: 'Buttons'` lists the component under that page of the library in the catalog, as in a Figma library.

## Step 5. Prove it on the real flow
Migrate the look & feel flow first (`hifi-screens`), then the rest. Look at the screenshots, not the code: hierarchy, rhythm, the three states of each list. Everything a screen cannot express with the system is a finding for the system: a missing variant, a missing token, a component that should exist. Fix it in the system and use it; the one-off with `// ds-exception: <why>` stays for the person to approve (`hifi-screens`).

## Done means
- `npm run check:ds`: 0 errors, 0 warnings, and exceptions only with a reason the person agreed to.
- Every colour pair passes; every component is documented with all its variants and states; nothing in the catalog is unused without a reason.
- The README shows how the direction became the foundations, and the person approved the system.
