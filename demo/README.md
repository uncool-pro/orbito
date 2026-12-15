# Demo application: Leafy

A fictional plant-care app, built the way Orbito expects a project to be built. Use it to see what the tool does and as the reference structure for your own project: everything it needs is in this one folder.

```sh
npm install
npm run dev          # http://localhost:5190
npm run check:ds     # design-system rules
```

Open `#/board` for the flows, `#/ds` for the design system, `#/s/PL-01` for a single screen.

## What is inside

```
demo/
  orbito.config.ts             project settings: title, language, default viewport
  index.html, src/main.tsx     entry point (mounts the viewer; nothing to change here)
  vite.config.ts               Vite + the Orbito plugin
  design-system/
    tokens.json                every value: colours (six plant colours), type, tracking, spacing, sizes, radius, effects, motion — each with a usage note
    fonts.css                  the typeface, loaded from public/fonts (no request leaves the project)
    atoms/                     Text, Icon, Button, IconButton, Badge, PlantPhoto …   (built from tokens)
    molecules/                 PlantTile, PlantThumb, ListItem, Field, Stat …         (built from atoms)
    organisms/                 AppBar, TabBar, ActionBar, ColourHero, DataTable …     (built from molecules and atoms)
    templates/                 PhoneScreen, AdminPage                                  (the frame of every screen)
    <Component>.docs.tsx       description, do / don't, every variant and state — shown in the catalog
    index.ts                   the only entry point screens import from
  screens/
    plants/  account/  admin/  one file per screen: <id>.screen.tsx with `meta` (code, title, viewport…)
    data.ts                    fictional data shared by screens, with each plant's colour and photo
  public/
    photos/                    plant photos (Unsplash licence, see below)
    fonts/                     Bricolage Grotesque (SIL Open Font License, see below)
  flows/                       pages and flows of the board; a flow can have versions (e.g. after a UX audit)
  reviews/                     reports that versions point to (findings #1, #2 … appear in the details of the changed screen)
  .orbito/status.json          screen statuses, written from the board
  satellites/leafy-content/    a satellite of the team's own: a content writer and its care-tips skill
```

What it shows:

- **Mobile and web in one project:** the app screens use the `mobile` viewport, the admin screens `desktop`.
- **Links drawn once:** buttons, tiles and rows take `to="<screen id>"`; the board finds the arrows itself.
- **Changes waiting for approval:** flow P1 has a version "After UX audit" with a reworked detail screen (`plant-detail-v2`) tied to findings in `reviews/2026-10-ux-audit.md`, and a second one, "Care notes first", that also replaces the detail screen (so its card reads Approved | B | C) and the success screen alone (Approved | Care notes first); the admin flow has "Denser catalogue" on a web screen, which Compare opens one over the other. In Latest each changed screen is drawn in the place of the one it replaces.
- **A team's own satellite:** `satellites/leafy-content/` adds a content writer and a skill for care tips in the app's voice; the board lists it as the team's, next to Orbito's satellites ([docs/satellites.md](../docs/satellites.md)).
- **A design system that passes every rule:** `npm run check:ds` reports 0 issues; add `color: '#ff0000'` to any screen to see a rule fire.
- **A look of its own ("Kolor"):** every plant has its own colour, and its photo is either blended into it (a photo on a clean, light background, multiplied into the colour) or framed inside it (a photo with a room behind it). Which one is decided once per photo, in `screens/data.ts`.

## Licences of the photos and the font

The demo's code is MIT, like the rest of Orbito. Two kinds of files in it are not:

- **Photos** in `public/photos/` are from Unsplash, under the [Unsplash License](https://unsplash.com/license) (free to use, commercial use included, no attribution required, but not MIT). `public/photos/SOURCES.md` lists each photo and its page. `peperomia.jpg` shows a Calathea orbifolia and `fern.jpg` a bird's nest fern; the app names them that way.
- **The font** in `public/fonts/` is Bricolage Grotesque, under the SIL Open Font License 1.1 (`public/fonts/OFL.txt`).

They are here only to show what a finished project looks like: look, but do not take them for your own work through Orbito. Orbito's MIT licence does not cover them and gives you no rights to them; any use is between you and their authors, under their own licences. Delete the demo (see the root `CLAUDE.md`) and everything left in Orbito is MIT.

## Removing the demo

When you start your own project, ask your agent: "remove the demo application". The steps are in the repository `CLAUDE.md` ("Demo application").
