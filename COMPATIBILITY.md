# What you can rely on

Your project, and every satellite your team builds, leans on parts of Orbito: where files live, the markup in your screens, the names your code imports, the commands you run. This page lists those parts and says how much each one may change from one version to the next. If a part is not on this page, it is Orbito's own business and can change in any release.

## Four kinds of promise
- **Fixed.** It stays as it is. If Orbito ever needs another form, the new one is added alongside and the old one keeps working.
- **Kept, with notice.** It can change, but never overnight. The old form is marked as deprecated and still works through the next minor version, at the very least; [UPGRADE_NOTES.md](UPGRADE_NOTES.md) says what changed, and `orbito update` moves your project over when a machine can do it.
- **Grows only.** New optional fields, keys or values can arrive in any version. Nothing is renamed or taken away, whatever reads the file skips what it does not recognise, and whatever writes it keeps what it does not recognise as it was.
- **Internal.** No promise.

Many parts are kept, with notice, as a whole, and grow only in their fields. Each line below says which. The paths in brackets show where the part is defined in this repository.

## Files in your project
- **Fixed:** where things live. Screens in `screens/**/<id>.screen.tsx`, flows in `flows/**/*.flow.ts`, the design system in `design-system/` (its levels, `index.ts`, `tokens.json` and `*.docs.tsx`), requirements in `requirements/*.md` (optional: Orbito reads them when they are there, and requires none; the `requirements` fields of screens and flows stay valid either way), comments in `comments/<screen>/<id>.md`, statuses in `.orbito/status.json`. (`core/src/load.ts`, `vite-plugin/src/index.ts`)
- **Fixed:** names that point at things. A screen's id is its file name; the screen's `code`, the ids of flows and their versions, and status keys of the form `flow:<page>/<flow>`. (`core/src/load.ts`, `core/src/status.ts`)
- **Kept, with notice; fields grow only:** the project's version, `.orbito/project.json`, with `schema`, `orbito` and `format`. `format` goes up only when a change needs a migration. When a project's `format` is newer than the engine understands, the board shows an error instead of guessing, and `orbito update` stops before it changes anything; a project last updated by a newer Orbito gets a warning, since going back to an older version is allowed. (`core/src/project-version.ts`, `cli/src/install.ts`)
- **Kept, with notice; values grow only:** what the data files say: status values, the front matter of comments, the headings of requirements, the review table. (`core/src/status.ts`, `core/src/comments.ts`, `core/src/requirements.ts`, `viewer/src/board/findings.ts`)
- **Kept, with notice:** the shape of `tokens.json`, and how each token becomes a `--<name>` CSS variable. (`core/src/ds.ts`)

## What your screens use
- **Fixed:** the link attributes `data-pd-to`, `data-pd-back`, `data-pd-trigger`, `data-pd-href` and `data-pd-frame`. (`runtime/src/Link.tsx`, `runtime/src/frames.tsx`)
- **Kept, with notice:** the types `defineConfig` and `ProjectConfig`, `defineScreen` and `ScreenMeta`, `definePage`, `Page`, `Flow` and `FlowVersion`, `defineDocs` and `ComponentDocs`. (`core/src/model.ts`, `core/src/ds.ts`)
- **Kept, with notice:** the runtime: `Link`, `useLinkProps`, `LinkTarget`, `Trigger`, `Transition`, `DeviceScreen`, `PageScreen`, `useFrame`, `goTo`, `goBack` and the frame modes. (`runtime/src/index.ts`)
- **Kept, with notice:** the built-in viewports `mobile`, `mobile-small`, `mobile-large`, `tablet`, `tablet-web`, `laptop`, `desktop` and `mobile-web`. (`BUILT_IN_VIEWPORTS` in `core/src/model.ts`)
- **Kept, with notice:** what your `src/main.tsx` calls: the options of the `orbito()` plugin, and `mount()` with `LoadedProject`. (`vite-plugin/src/index.ts`, `viewer/src/index.tsx`)

## Satellites, skills and agents
- **Kept, with notice; fields grow only:** a satellite's `satellites/<id>/satellite.json` and its folders `skills/<name>/SKILL.md` and `agents/<name>.md`. The fields are `id`, `title`, `description`, `always` and `requires`, and the optional `members`, `features`, `extends`, `scope` and `replaces`. An unknown field is skipped. When a new field is one an older Orbito must not skip, the file says so with a higher `schema`, and an older Orbito refuses the satellite rather than installing it wrongly:
  - `members`, `features` and `extends` need no new `schema`. An older Orbito that skips them still does the right thing: a group has no skills of its own and its members install as ordinary satellites, `features` only matter to a board that knows them, and an extension installs as an ordinary satellite.
  - `"scope": "local"` needs `"schema": 2`. An older Orbito would install such a satellite where git commits it.
  - `"replaces"` needs `"schema": 2`. An older Orbito would install Orbito's own satellite next to the team's version.
  - Files with `"schema": 1` keep working as they are.

  (`core/src/satellites.ts`)
- **Kept, with notice; fields grow only:** which satellites are on. The team's choice is `.orbito/satellites.json` (`{ "satellites": [...] }`), committed with the project; without it every satellite is on. One person's own launch is `.orbito/satellites.local.json` (`{ "satellites": [...], "off": [...] }`): satellites added for that person, and the team's ones they turned off, never an always-on one. The `*.local.*` rule keeps it out of git. (`core/src/satellites.ts`, `cli/src/shelf.ts`)
- **Kept, with notice; fields grow only:** Orbito's record of what it installed, `.orbito/managed.json`. It holds `version` and `items` (a fingerprint of each file) and, from 0.9.71, `satellites` (what each satellite brought, with its `scope` and `extends`) and `replaced` (which of Orbito's satellites the team replaced, with what, and a fingerprint of Orbito's version at the time). What is on only on one computer (a satellite that person launched, a satellite marked `local`) is listed, in the same shape, in `.orbito/managed.local.json`, never committed; the shared file depends only on the team's choice. A fingerprint reads text files with Windows line endings (CRLF) as LF. (`cli/src/manifest.ts`, `cli/src/install.ts`)
- **Kept, with notice:** a `LOCAL.md` next to a skill holds the team's own rules for it. The skill reads it; an update never creates or edits it, and never deletes it without a copy: when the skill goes (its satellite switched off, or retired), the folder is saved to `.orbito/backup/<date>/` first. (`cli/src/install.ts`, `cli/src/manifest.ts`)
- **Kept, with notice:** `.orbito/incoming/` holds Orbito's newer version of an item the team changed, until someone compares the two. Paths inside it repeat the path in the project, for example `.orbito/incoming/.claude/skills/<name>`. (`cli/src/install.ts`)
- **Kept, with notice:** a satellite Orbito retires. Its id stays reserved (a team's satellite cannot take it), and a project that still names it keeps working: the update and the board never stop for it, and say what they did instead. Today there is one, `requirements` (retired in 0.9.71; its skills `user-stories`, `prototype-scope` and `value-proposition` moved to `ux-design`, and `requirements-sync` became `tracker-notes`). Named in `.orbito/satellites.json` or `.orbito/satellites.local.json`, it is ignored with a warning. A team satellite with `"extends": "requirements"` extends `ux-design` instead; with `"replaces": ["requirements"]` it replaces nothing and stays an ordinary satellite (a skill of its own with a name that moved needs another name, and the update says so before it touches anything); with `"requires": ["requirements"]` the need is met by `ux-design`; as a `members` entry it is left out. An update removes what Orbito installed from the retired satellite, saving first a copy of anything you changed and every `LOCAL.md`. (`core/src/satellites.ts`, `cli/src/install.ts`)
- **Fixed:** the `team-` prefix belongs to teams. Orbito will never ship a satellite, skill or agent whose name starts with `team-`, so your own items named that way can never clash with a future Orbito item. (`satellites/`, `cli/src/install.ts`)
- **Kept, with notice; keys grow only:** the front matter of skills and agents: `name`, `description`, `model`, `effort`, `skills` and `orbito-kind` (`lead`, `process` or `competence`, as a plain key), and the names of Orbito's own skills and agents. (`core/src/team.ts`)
- **Kept, with notice; columns grow only:** the `## Steps` table of a `process-*` skill, with the columns `# | Step | Role | Skill | Output | Gate`. A step is numbered `3`, or `3a` and `3b` for steps that run side by side. A gate in bold is a decision a person makes. A Gate cell that ends in `↺ <step number>` sends the work back to that step, an earlier one or the same one, when the gate is not passed. New columns may come after `Gate`; the existing ones keep their names and places. (`core/src/process-graph.ts`, `core/src/team.ts`)
- **Kept, with notice; values grow only:** how a project records where it is in a process, in `.orbito/process.md`. A `## Process progress` section starts with a `Process: process-<name>` line, followed by one line per step, `- <step number>: <status>`, with an optional note after a dash. The statuses are `todo`, `current`, `done` and `skipped`. Progress belongs to the process its `Process:` line names, and to no other. (`core/src/process-graph.ts`)

## Commands and the board
- **Kept, with notice:** the CLI's commands and flags, and the npm scripts of a new project. (`cli/src/bin.ts`, `templates/base/package.json`)
- **Kept, with notice:** the ids of the `check:ds` rules. A new rule starts as `info` and stays there through one minor version; only then can it become a `warning` or an `error`. (`core/src/ds.ts`, `cli/src/analyze.ts`)
- **Kept, with notice:** the board's addresses `#/board`, `#/flows`, `#/s/<id>`, `#/ds` and `#/skills`. (`viewer/src/app/routes.ts`)

## Internal
- The block Orbito writes in `.git/info/exclude`, between `# orbito: local satellites` and `# /orbito`. It lists the paths of everything with a local scope and is rewritten on every update. Orbito never touches the rest of that file or the shared `.gitignore`. (`cli/src/shelf.ts`)
- The `satellites` list in the virtual project (`virtual:orbito/project`), with each satellite's `id`, `title`, `description`, `source`, `origin`, `scope`, `always`, `members`, `group`, `extends`, `extensions`, `features`, `on`, `personal`, `state`, `skills`, `agents` and `counts`. It is the board's own data. (`core/src/satellites.ts`, `vite-plugin/src/satellites.ts`)
- The rest of what `@uncool-pro/orbito-core` and `@uncool-pro/orbito-runtime` export, for example `registerParents`, `FrameContext` and `computeLayout`. The process graph functions (`parseProcessSteps`, `processGraph`, `processProgress`, `progressBelongsTo`, `gateOf`) are here too: nothing draws the graph yet, so their shapes can still change. The files they read are promised above.
- Layout constants such as `G` and `FG`, the flows graph, the camera, translations and the board's interface.

## How the promises are checked
Tests pin the names that `@uncool-pro/orbito-core` and `@uncool-pro/orbito-runtime` export (`packages/core/test/exports.test.ts` and `packages/runtime/test/exports.test.ts`). Adding or removing a name makes them fail, so the change cannot slip through review unnoticed. The same pull request adds the name to this page, or says why it is internal.

## Supported versions
Two: the newest stable version and the beta in progress. `orbito update` brings an older project up to date; anything you have to do by hand is in [UPGRADE_NOTES.md](UPGRADE_NOTES.md).

## Outside these promises
Edits to the engine itself, the folder Orbito is installed in, or to anything in `node_modules`. An update can wipe them out, and while they are there `orbito update --pull` will not run. To change how Orbito behaves, use a satellite of your own or a `LOCAL.md` next to a skill, or propose the change to Orbito.
