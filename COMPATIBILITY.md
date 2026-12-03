# Compatibility

People's projects and their own satellites depend on parts of Orbito. This page says which parts, what may change and how. Anything not listed here is internal and may change in any release.

## Classes
- **FROZEN**: never changes. A new form may be added next to it.
- **STABLE**: changes only through deprecation. The old form keeps working for at least one minor release, marked deprecated, with an entry in [UPGRADE_NOTES.md](UPGRADE_NOTES.md) and, if it can be done mechanically, a migration in `orbito update`.
- **ADDITIVE**: new optional fields and values may appear in any release; readers ignore what they do not know; nothing is removed or renamed.
- **INTERNAL**: no promise.

## Surfaces
| Surface | Class | Defined in |
|---|---|---|
| Project file convention: `screens/**/<id>.screen.tsx`, `flows/**/*.flow.ts`, `design-system/` (levels, `index.ts`, `tokens.json`, `*.docs.tsx`), `requirements/*.md`, `comments/<screen>/<id>.md`, `.orbito/status.json` | FROZEN | core/src/load.ts, vite-plugin/src/index.ts |
| Screen id = file name; screen `code`; flow and version ids; status key `flow:<page>/<flow>` | FROZEN | core/src/load.ts, core/src/status.ts |
| Link markup `data-pd-to`, `data-pd-back`, `data-pd-trigger`, `data-pd-href`, `data-pd-frame` | FROZEN | runtime/src/Link.tsx, runtime/src/frames.tsx |
| Satellite manifest `satellites/<id>/satellite.json` (`id`, `title`, `description`, `always`, `requires`; and, optional, `members`, `features`, `extends`, `scope`), with the folders `skills/<name>/SKILL.md` and `agents/<name>.md`; unknown fields are ignored, and a field an older Orbito must not ignore raises `schema`, which an older Orbito refuses. `members`, `features` and `extends` need no `schema`: an older Orbito that ignores them still works (a group has no skills of its own and its members are ordinary satellites; `features` only matter to an interface that knows them; an extension is installed as an ordinary satellite, on when it is chosen or when no choice was made). `"scope": "local"` (a satellite that is never committed) needs `"schema": 2`: an older Orbito that ignored it would install the satellite and leave it where git commits it, so it refuses it instead. `"replaces"` (a team's own version that takes the place of one of Orbito's satellites) needs `"schema": 2` too: an older Orbito would install Orbito's version next to it. Schema 1 files keep working unchanged | STABLE (+ADDITIVE fields) | core/src/satellites.ts |
| The team's choice of satellites, `.orbito/satellites.json` (`{ "satellites": [...] }`; without the file every satellite is on), committed; and one person's launch, `.orbito/satellites.local.json` (`{ "satellites": [...], "off": [...] }`: satellites added for them, and some of the team's turned off; never an always-on one), git-ignored by `*.local.*` | STABLE (+ADDITIVE fields) | core/src/satellites.ts, cli/src/shelf.ts |
| The block Orbito owns in `.git/info/exclude` (`# orbito: local satellites` … `# /orbito`): the paths of everything whose scope is local, rewritten on every update; the rest of the file and the shared `.gitignore` are never touched | INTERNAL | cli/src/shelf.ts |
| The `satellites` list of the virtual project (`virtual:orbito/project`): for each satellite `id`, `title`, `description`, `source`, `origin`, `scope`, `always`, `members`, `group`, `extends`, `extensions`, `features`, `on`, `personal`, `state`, `skills`, `agents`, `counts` | INTERNAL (the viewer's own data) | core/src/satellites.ts, vite-plugin/src/satellites.ts |
| The list of what Orbito installed, `.orbito/managed.json`: `version`, `items` (fingerprints) and, from 0.9.71, `satellites` (what each satellite brought, with its `scope` and `extends`) and `replaced` (Orbito's satellites the team replaced: by which, and a fingerprint of Orbito's version) | STABLE (+ADDITIVE fields) | cli/src/manifest.ts, cli/src/install.ts |
| The project's version, `.orbito/project.json` (`schema`, `orbito`, `format`): `format` rises only when a change needs a migration; a project with a higher `format` than the engine reads is an error on the board | STABLE (+ADDITIVE fields) | core/src/project-version.ts |
| `LOCAL.md` next to a skill: the team's own rules for it; read by the skill, never created, changed or removed by an update | STABLE | cli/src/install.ts, cli/src/manifest.ts |
| `.orbito/incoming/`: the newer version of an Orbito item the team changed, waiting to be compared; mirrors the path under the project (`.orbito/incoming/.claude/skills/<name>`) | STABLE | cli/src/install.ts |
| Names starting with `team-`: Orbito never ships a satellite, skill or agent whose name starts with `team-`, so a team's own items with that prefix never collide with a future Orbito item | FROZEN | satellites/, cli/src/install.ts |
| Skill and agent front matter: `name`, `description`, `model`, `effort`, `skills`, and `orbito-kind` (`lead`, `process` or `competence`; a flat key), plus the names of Orbito's skills and agents | STABLE (+ADDITIVE keys) | core/src/team.ts |
| The Steps table of a `process-*` skill: `## Steps` with the columns `# | Step | Role | Skill | Output | Gate`; step numbers `3` or `3a`/`3b` (side by side); a bold gate is a person's decision; a Gate cell that ends with `↺ <step number>` sends the work back to that earlier (or the same) step when the gate fails. Other columns may be added after `Gate`; none is renamed or removed | STABLE (+ADDITIVE columns) | core/src/process-graph.ts, core/src/team.ts |
| The progress marker in `.orbito/process.md`: a `## Process progress` section with a `Process: process-<name>` line, then one line per step, `- <step number>: <status>` with an optional note after a dash; statuses `todo`, `current`, `done`, `skipped`. Progress counts for a process only when its `Process:` line names it | STABLE (+ADDITIVE values) | core/src/process-graph.ts |
| Types: `defineConfig` / `ProjectConfig`, `defineScreen` / `ScreenMeta`, `definePage` / `Page` / `Flow` / `FlowVersion`, `defineDocs` / `ComponentDocs` | STABLE | core/src/model.ts, core/src/ds.ts |
| Runtime API: `Link`, `useLinkProps`, `LinkTarget`, `Trigger`, `Transition`, `DeviceScreen`, `PageScreen`, `useFrame`, `goTo`, `goBack`, frame modes | STABLE | runtime/src/index.ts |
| Built-in viewport keys `mobile`, `mobile-small`, `mobile-large`, `tablet`, `tablet-web`, `laptop`, `desktop`, `mobile-web` | STABLE | core/src/model.ts (`BUILT_IN_VIEWPORTS`) |
| `tokens.json` shape and the `--<name>` mapping | STABLE | core/src/ds.ts |
| Data files: status values, comment front matter, requirements headings, review table | STABLE (+ADDITIVE values) | core/src/status.ts, core/src/comments.ts, core/src/requirements.ts, viewer/src/board/findings.ts |
| `check:ds` rule ids; a new rule enters as `info` for one minor release before it may become `warning` or `error` | STABLE | core/src/ds.ts, cli/src/analyze.ts |
| CLI commands and flags, project npm scripts | STABLE | cli/src/bin.ts, templates/base/package.json |
| Board routes `#/board`, `#/flows`, `#/s/<id>`, `#/ds`, `#/skills` | STABLE | viewer/src/app/routes.ts |
| `orbito()` plugin options, `mount()` / `LoadedProject` used by the project's `src/main.tsx` | STABLE | vite-plugin/src/index.ts, viewer/src/index.tsx |
| Everything else: layout constants (`G`, `FG`), the flows graph, the camera, i18n, viewer UI, and the rest of what `@uncool-pro/orbito-core` and `@uncool-pro/orbito-runtime` export (for example `registerParents`, `FrameContext`, `computeLayout`, and `parseProcessSteps`, `processGraph`, `processProgress`, `progressBelongsTo`, `gateOf`: nothing draws the process graph yet, so their shapes may still change; the files they read are the rows above) | INTERNAL | n/a |

The list of names that `@uncool-pro/orbito-core` and `@uncool-pro/orbito-runtime` export is pinned by `packages/core/test/exports.test.ts` and `packages/runtime/test/exports.test.ts`: adding or removing a name fails it, so the change shows in review. A change there needs a line on this page (or the reason it is internal) in the same pull request.

## Supported versions
The latest stable release and the current beta. Older projects are upgraded with `orbito update`; what to do by hand, if anything, is in [UPGRADE_NOTES.md](UPGRADE_NOTES.md).

## What is not covered
Edits inside Orbito's own folder (the engine) or inside `node_modules`. They work until the next update and block `orbito update --pull`. Change behaviour with a satellite of your own or a skill's `LOCAL.md` instead, or propose the change upstream.
