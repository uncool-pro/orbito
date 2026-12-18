# Orbito skills and agents

Skills package the product design process of Orbito: what good work looks like at each stage, how to check it, and when to hand over. They are written as principles, criteria and examples, not as step-by-step scripts, so they work with any capable model. creating a project (`packages/create`) copies them into a project's `.claude/skills/` and the agents into `.claude/agents/`; `orbito update` refreshes them. The skills map in Orbito (`#/skills`) shows the same structure.

## Satellites

Skills and agents ship in satellites: a folder `satellites/<id>/` with a `satellite.json` and its `skills/` and `agents/`. A satellite is data (nothing in it is run), so a team can add its own the same way. How a team builds and tunes satellites, what an update does with each, and the file reference: [docs/satellites.md](../docs/satellites.md).

| Satellite | What |
|---|---|
| `orbit` | Orbito itself: the lead, the processes, the audits and synthetic users. Always on |
| `product-design` | a group: UX Design and UI Design as one satellite with two moons, `ux-design` and `ui-design`. Always on (every interface needs both roles, even when one person plays both); the group has no skills of its own. Requirements are not a satellite: they stay in the team's tracker. The old `requirements` satellite is retired (its skills went to `ux-design`) |
| `dev` | for testers and developers: switches on the dev seat of the board (feature `dev-mode`) and brings `dev-handoff` |
| `rapid-prototyping` | a clickable app in days, for a client meeting, a workshop or discovery: switches on the rapid mode (feature `rapid-mode`: the screens and the way through them, no right panel, each screen's note in the prototype) and brings `process-rapid-prototype` and `screen-notes`. Uses the UX and UI designers of Product Design, which are always on |

`satellite.json`: `id` (the folder name), `title`, `description`, and optional `always`, `requires`, `members`, `features`, `extends`, `scope`.
- `members`: a group. Its members must exist, cannot be groups, and belong to one group at most. A group is on exactly when its members are; naming the group in a choice names its members.
- `features`: parts of the interface the satellite switches on (known now: `dev-mode`, `rapid-mode`). Honoured only for Orbito's own satellites; a team's satellite that declares one gets a warning and nothing happens.
- `extends`: a team's satellite adds its skills and agents to an Orbito satellite (`"extends": "ux-design"`). It is on whenever the parent is, shown inside the parent on the board as coming from the team, and may not use a name the parent has. It cannot be a group, cannot extend another extension and cannot extend a group.
- `scope`: `team` (default; in git) or `local` (only on this computer; never committed). `local` needs `"schema": 2` so an older Orbito refuses it instead of committing it. Orbito keeps the folder and the skills it installs out of git (`.git/info/exclude`); change the field and update to move it. A file git already tracks has to leave git by hand (`git rm --cached`).

## Which satellites are on: two layers
1. **The team's shelf, in git:** every satellite folder, and `.orbito/satellites.json` (`{"satellites": [...]}`), the team's default choice. Without the file every satellite is on.
2. **A person's launch, local:** `.orbito/local/satellites.json` (`{"satellites": [...], "off": [...]}`, in the personal folder `.orbito/local/`, whose content git ignores). `satellites` adds satellites for this person; `off` turns off ones the team chose. An always-on satellite cannot be turned off. A mistake in this file is a warning, never an error for the team.

The effective choice is the always-on ones, plus the team's, plus the person's additions, minus the person's `off`. Whatever is on only because of the personal file has scope `local`: its skills and agents are installed into `.claude/` like the others, recorded as local in `.orbito/managed.json`, and listed in a block Orbito owns in `.git/info/exclude`, rewritten on every update. The shared `.gitignore` is never touched, and outside git nothing is written. One rule makes the block: every installed or project item whose scope is local. A satellite a person switches off for themselves (`off`) stays installed, because it is the team's: nothing is deleted, so nothing can be committed as deleted. It shows as off for them (`on: false`, `personal: 'off'`) and the `orbito` skill tells the AI not to use its skills and agents for that person. Only what was installed locally (scope `local`) is removed when it is switched off.

## Three layers

1. **Orbito, the lead** (the main session, strongest model) — talks to the person, writes the project strategy, picks and adapts a process, routes work to the roles, asks for decisions. Skills: `orbito`, `orbito-workspace`, `project-kickoff`, `product-feedback`.
2. **Processes** Orbito runs (`process-*`) — the recommended path for a kind of project; each has a **Steps** table: step · role · competence · output · gate (where the person decides).
3. **Roles and their competences** — agents, each preloading its own skills (`skills:` in the agent file).

Every skill says which layer it is in its front matter, with a flat key: `orbito-kind: lead | process | competence`. The skills map reads it, so a team's own skill with `orbito-kind: process` (and a **Steps** table) shows among the processes, marked as the team's own. A skill without the key is placed as before: the four names above are the lead, a `process-` name is a process, the rest are competences.

## Processes

| Process | For |
|---|---|
| `process-new-product` | a new product (greenfield): stories → IA → flows → lo-fi → review and notes for the tracker → look & feel → design system → hi-fi → audits → synthetic users |
| `process-redesign` | something that exists: sort and audit it → keep / fix / redo → changes as versions → notes for the tracker |
| `process-rapid-prototype` | (satellite `rapid-prototyping`) a clickable app in days, for a client: the person picks what goes in and which comes first, how it works (screens, audited until clean, a look on top if wanted) or how it looks (three screens in three looks); every screen gets its note, why it is so |
| `process-landing-page` | a landing page that is both the mockup and the site: funnel → value proposition → page copy → lo-fi → look & feel → hi-fi → checks → static export |

## Roles and competences

| Agent | Model (optimal) | Competences (skills) |
|---|---|---|
| `ux-designer` | Opus high (`value-proposition`: Opus high) | `user-stories` (turn what the product manager brought into stories with acceptance criteria) · `prototype-scope` · `value-proposition` (audience, values, proof, personas) · `information-architecture` · `user-flows` (built from the stories and linked to them) · `wireframes` (designed and built in code) · `ux-writing` · `page-copy` · `tracker-notes` (a plain description of a feature for a ticket, and what changed against it; on request, nothing syncs by itself) |
| `ui-designer` | Opus medium (`look-and-feel`: Opus high; `make-changes`: Sonnet high) | `look-and-feel` (asks for inspirations first) · `design-system` (also from scratch) · `hifi-screens` (hi-fi screens) · `make-changes` (a requested change: this screen, or the design system first) |
| `design-auditor` | Opus medium | `ux-audit` · `ui-audit` · `accessibility-audit` — every audit, never by the role that built the work |
| `synthetic-user` | Sonnet high | one persona inside `synthetic-usability` (run by Orbito and the UX designer) |

Model tiers are set in each agent's `model` and `effort` fields — the values in this repository are the **optimal** mode. The two modes are profiles in `satellites/orbit/models.json` (copied to a project's `.orbito/models.json`): **optimal** (the agent files' own values) and **high** (Opus everywhere, one effort step up, very high where the work is strategic). The mode is personal — `orbito models high` saves it in `.orbito/local/models.json`, git-ignored; `--team` sets the team's default in `.orbito/settings.json` — and Orbito passes the profile's model and effort each time it calls an agent, so agent files never change. A competence that needs more than the rest of its role's work gets its own line, `<role>/<skill>`. The floor and the steps: **Sonnet high** is the lowest anything runs on, and only for work that is repeated or run many times in parallel (synthetic personas) or routine (requested changes, `make-changes`); **Opus medium** is the default for the work itself; **Opus high** for strategic decisions made once that everything after builds on (the lead, information architecture and flows, the value proposition, look & feel) — **very high** (`xhigh`) for these in the high mode. Anything code can check (design-system rules, links, dead ends, contrast) is checked by code, not by a model.

## How the layers meet
- A request for one competence ("do the information architecture") goes straight to its role; no process needed.
- A project gets a process in Orbito's strategy (`.orbito/process.md`), adapted to what already exists (`orbito` → "Start from what exists").
- The stories are the design's input: the UX designer turns what the product manager brought from the tracker into stories (`user-stories`), builds the flows and screens from them and links the stories to both (`meta.requirements`, the flow's `requirements`, and `requirements/` when the project keeps a copy). After the client approves, `tracker-notes` writes what was approved and what changed against the tickets, for the person to paste into the tracker.

Throughout: anonymous notes about Orbito itself go to `feedback.md` (`product-feedback`), for the person to review and send to orbito@uncool.pro.

## Status
Beta 0.9 skills. Planned: product demo, discovery and research (interviews and synthesis), product analytics; a lighter orchestrator on a local model.
