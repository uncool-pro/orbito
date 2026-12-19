# Architecture

How Orbito is put together, for developers reading or changing its code. For what Orbito is and how to use it, see the [README](../README.md); for running it in a container, [DOCKER.md](../DOCKER.md).

## In one paragraph

A designer's project is a folder of ordinary React + TypeScript files: screens, flows, a design system. Orbito reads that folder through a Vite plugin, renders every screen live in the browser, finds the links between screens by rendering each one once, and lays the screens out as flows on a board. There is no server of Orbito's own and no database: the files are the data, git is the history, and the agent (Claude Code, Codex, Cursor or another) changes the files while the board shows the result.

## The packages

npm workspaces; every package runs from its TypeScript sources (Node 22.18+ strips the types, Vite compiles them for the browser), so there is no build step during development.

```
                        ┌──────────────────────────── the browser ────────────────────────────┐
                        │                                                                     │
  project files ──▶ vite-plugin ──▶ virtual:orbito/project ──▶ viewer ──▶ board, flows, prototype,
  (screens, flows,      │           (screens, flows, tokens,     │          catalog, skills map
   design system,       │            report, team, statuses,     │
   statuses, comments)  │            comments, requirements)     ├── runtime  (what mockups import)
        ▲               │                                        └── core     (model, layout, graph)
        │               └── dev endpoints /__orbito/* ◀── fetch ──┘
        │                    (statuses, comments, settings, files, code)
        └──────────── written by the board (statuses, comments, settings, a person's satellite choice) and by the agent (everything)

  cli ── orbito check ds · check flows · export · update · models          create ── a new project from templates/base
```

| Package | Job | May import |
|---|---|---|
| `core` | The project model and everything that can be computed without a browser: loading the file convention, the board layout, the flows graph, the design-system model, statuses, comments, requirements, the team. Pure functions, unit-tested. | nothing else of Orbito; never React or the DOM |
| `runtime` | What mockups import: `Link` / `useLinkProps`, `Transition`, the frames `DeviceScreen` and `PageScreen`, `useFrame`. Small on purpose: every project depends on it. | React |
| `viewer` | The browser app: the shell (top bar, left panel, right panel, island), the board, the flows diagram (a page drawn as features, or one feature with its states and loops), the prototype, the design-system catalog, the skills map. | core, runtime |
| `vite-plugin` | Assembles the project for the browser as one virtual module, pushes changes to the open board, and serves the few dev endpoints the board needs. | core, cli |
| `cli` | `orbito check ds` (the design-system analyzer, on the TypeScript AST), `orbito check flows` (do the flows still match the screens, and can the diagram be read), `orbito export` (one screen as a static page; with `--prototype`, the clickable prototype as a zip of static files to host yourself, built in the system's temporary folder from a small entry of its own, `prototype.ts`, never the board's project module), `orbito update` (refreshes what Orbito installs in a project), `orbito models`. Also the file helpers the plugin shares. | core |
| `create` | Makes a new project from `templates/base` and installs Orbito's skills into it. | cli |

`templates/base` is what a new project starts from; `demo/` (Leafy) is a finished example project and the reference for the file convention.

## How a screen gets onto the board

1. **Files.** `screens/**/<id>.screen.tsx` exports the component and `meta` (`defineScreen`); `flows/*.flow.ts` lists screens in order (`definePage`). The file name is the screen's id.
2. **The plugin** turns them into `virtual:orbito/project`: the modules found by `import.meta.glob`, plus everything read from files on the server side (tokens, the design-system report, statuses, comments, requirements, the team). A file that fails to load becomes a problem shown on the board, not a blank page.
3. **`loadProject`** (`core/src/load.ts`) builds the model and reports what is wrong: duplicate ids or codes, flows that name missing screens, unknown viewports.
4. **The probe** (`viewer/src/board/probe.tsx`) renders every screen once, offscreen, at its real size, and records each element marked `data-pd-to` with its position. That is the link map. Links are declared once, where they are drawn; nobody draws arrows by hand.
5. **The layout** (`core/src/layout.ts`, `layoutBoard`) lays the board out as the flows diagram drawn with live screens (below): one field per feature, each card at the size of its screen with room for the interface around it (the version switch above, the "In review" tag below), every arrow starting beside the element that triggers it and carrying its label. It knows nothing of versions (never a field of versions): it lays out the flows the view gives it. `boardFeatures` gives the left panel the same features. The flows graph (`core/src/flowgraph.ts`) uses the same link map to find dead ends, unreachable screens and missing steps.
   **The flows diagram** (`#/flows`) is the same picture with small cards, drawn by a pure engine, `core/src/diagram.ts`: it takes the structure of a page's flows (screens in order, `path`, optional `states` and `layout` hints) and the link map, makes every happy flow a feature and hangs each alternative or negative flow on the feature it first shares a screen with (a screen two features pass through is live in the first, a small card pointing to it in the other), lays out rows, states, branches and loops from rules (tight in a plain run, roomier next to branches, never less than a label plus margins), routes right-angle arrows around the cards (`diagram-route.ts`) and places labels. `buildDiagram` runs it as phases with small hand-offs, each a pure function in its own module: the structure (`diagram-structure.ts`), what each feature shows, its layout in its field and where the fields stand (`diagram-arrange.ts`, `diagram-place.ts`, the distances in `diagram-units.ts`), the arrows (`diagram-edges.ts`) and their labels (`diagram-labels.ts`); `core/test/diagram-phases.test.ts` tests each on its own. The board gives the engine each card's size, where its links start and the room its interface keeps (`DiagramCards.inset`). `diagram-check.ts` tells whether the result can be read and whether the structure is still fresh; `orbito check flows` runs it from the command line.
6. **The board** (`viewer/src/board/Board.tsx`) draws it, in the notation it shares with the Flows view (`notation/Notation.tsx` and what the pointer lights, `notation/light.ts`; styles in `styles/diagram.css`). What a card holds differs (a live screen or a name), and so do a few rules of each view: what the pointer lights (the board lights the related screens too, Flows only arrows), how each fits its camera, and what happens to the light after a render (the board puts it back at once, Flows when the pointer next moves: `useLight`'s `afterRender`). Board.tsx composes its parts: the camera, the first view and the cards that get their live screen (`useBoardCamera.ts`; the camera lives outside React, `canvas/controller.ts` writes one transform per frame; fit and the free area in `canvas/fit.ts`), selection, clicks and keys (`useBoardSelection.ts`, which asks the camera through a small `BoardCamera` interface), the active and the flashing card (`cardFocus.ts`), the highlight (`hover.ts`: a pure `boardLit` and the hook) and the drawing around the screens (`BoardDrawing.tsx`, drawn again only when the layout changes).

## How a change travels

- **The agent edits a screen:** Vite updates the module; the plugin also rebuilds the project module, because it carries the design-system report.
- **Someone sets a status or writes a comment on the board:** the board calls `/__orbito/status` or `/__orbito/comments`; the plugin writes one entry (statuses) or one file per comment, and every open board gets the new data without a reload.
- **Someone changes a setting in Settings:** the board calls `/__orbito/settings` with a scope (`local` for the person, `team` for the project, `models` for the person's own model mode, `.orbito/local/models.json`, which `orbito models` writes too); the plugin writes only that file, through the parser in `core/src/settings.ts`, and open boards get the change without a reload. The personal file is never part of the virtual module, so a build holds no personal data.
- **The agent edits `status.json`, a settings file or a comment file:** the plugin sees the change and pushes it to open boards the same way.
- **Tokens, fonts, requirements, model profiles:** the page reloads; these are read once when the project module is built. A person's own model mode is not one of them: the switch writes it and the board takes it in place (the team's roles are sent again for the new mode).

## Changes to approve

Reviewed work is not edited in place: a change sits in an open `version` of a flow, and while it waits the board draws its screen in the place of the approved screen it replaces. `core/src/screen-history.ts` is the one module that knows changes. `changes(pages, { exists })` works a project out once and is then asked: which changes wait (versions with the same key and name, across flows, are one), which change a screen belongs to and which touch it, which versions a screen has (the approved one and one per open change), what a view shows, where a change is in the decision, and what happens when it is approved (nothing is stored; git keeps the replaced screen). The viewer computes it once per project and every part asks it, so the board, the details, the review screen and the prototype always give the same answer. `view(view, choices)` gives the flows the layout gets (Approved is the approved screens; Latest puts the screen of each change where the screen it replaces stands, and a new screen after the one it says it comes `after`, else at the end of its flow) and the links to match, so arrows lead to and from the card that shows a screen; a switcher on the card chooses which version is shown there (kept in the shell state, `versionChoices`; the Approved / Latest switch clears it), and the prototype follows what the cards show (`screenFor`). A screen of a change whose file is missing is never drawn as a version: the approved screen keeps its place, the project shows a warning, and the review screen says the file is missing. The review screen (Compare, `#/review/<change>/<screen>`, one tab per screen of the change, the tab in the address) shows a screen of a change against the approved one, side by side for a phone, one at a time flipped before / after for a tablet or web screen, scaled only from outside. The decision goes to `.orbito/status.json` under the change's key (`change:<key>`: the version key, with a fingerprint only where the key cannot be written as it is or is shared by two changes, so it never moves when other changes come and go), the only thing the board writes; a decision dated before the change belongs to an earlier change with the same key. The skill `approve-change` does the rest in the files and in git (one commit, the tag `approve/<key>`, the decision taken out of the status file).

## Decisions worth knowing

- **No backend.** The files are the database and git is the history and the sync between people. Nothing to host, nothing to back up, and the agent works on the same files people review.
- **Links found, not declared.** Declaring arrows separately from the screens would drift; reading them from the rendered screens cannot.
- **The stable core.** Layout, flows graph, camera and input, link detection, screen frames, the file convention and `orbito update` are what people's projects depend on. They are fixed, not redesigned, and every fix comes with a test that fails without it (see [CONTRIBUTING.md](../CONTRIBUTING.md)).
- **Two ways to run, one codebase.** From the code, or sealed in a container (`ORBITO_CONTAINER` is the only switch). In the container the project is read-only except statuses, comments, the team's settings and the person's own folder (`.orbito/local/`: name and role, model mode, own choice of satellites; mounted as a folder that every clone has, through the folder's own `.gitignore` (`*`, `!.gitignore`)), the project's own `vite.config` is not run, and the page cannot call other sites. See [SECURITY.md](../SECURITY.md) and [DOCKER.md](../DOCKER.md).
- **Mockups, not production code.** Screens use only the design system; the analyzer enforces it (tokens for every value, no raw interactive elements, atomic levels). The rules are listed in [CLAUDE.md](../CLAUDE.md#design-system-rules-the-tool-enforces).

## Where to look

| To change… | Start in |
|---|---|
| what a project file means | `core/src/model.ts`, `core/src/load.ts` |
| the board's geometry | `core/src/layout.ts` (+ `core/test/layout.test.ts`) |
| gestures on the board | `viewer/src/canvas/` (+ `viewer/test/controller.test.ts`, `camera.test.ts`) |
| a design-system rule | `cli/src/analyze.ts` (+ `cli/test/analyze.test.ts`) |
| a dev endpoint | `vite-plugin/src/endpoints.ts` (+ `vite-plugin/test/endpoints.test.ts`) |
| what a new project gets | `templates/base`, `cli/src/install.ts` |
| an address in the viewer | `viewer/src/app/routes.ts` |
| a panel of the interface | `viewer/src/app/shell/` (one file per panel) |
| what a change to approve is, what a screen's versions are | `core/src/screen-history.ts` (+ `core/test/screen-history.test.ts`) |
| the review of a change | `viewer/src/review/ReviewPage.tsx` |
| a colour or size of the interface | `viewer/src/styles/base.css` (every `--pd-*` token) |
