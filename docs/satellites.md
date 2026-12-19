# Satellites: Orbito's know-how, and your team's

Orbito's AI team (the lead, the roles and their skills) comes in **satellites**. Your team can add satellites of its own and tune Orbito's without forking anything, and an update of Orbito never overwrites what your team made. You do all of it by asking your AI (Claude Code, Codex, Cursor or another agent): there is no editor in the interface, and none is needed.

This page is for the people who use and maintain a project. How Orbito's own satellites are organised is in [satellites/README.md](../satellites/README.md); what Orbito promises to keep stable is in [COMPATIBILITY.md](../COMPATIBILITY.md).

## What a satellite is

A folder with a `satellite.json` and some markdown:

```
satellites/<id>/
  satellite.json          id, title, description, and a few optional fields
  agents/<name>.md        roles: who does the work, on which model, with which skills
  skills/<name>/SKILL.md  competences and processes: how a piece of work is done well
```

A satellite is **data only**. Nothing in it is run: no scripts, no code, no parts of the interface. The update copies its skills and agents into the project's `.claude/`, where your AI reads them.

Orbito ships these:

| Satellite | What | On |
|---|---|---|
| Orbit (`orbit`) | Orbito itself: the lead, the processes, decisions and feedback, the audits | always |
| Product Design (`product-design`) | a group with two moons: UX Design (UX designer) and UI Design (UI designer) | always |
| Rapid Prototype (`rapid-prototyping`) | a clickable app in days, for a client meeting, a sale or a workshop: its process, the Rapid Prototype mode and a note next to each screen | when chosen |
| Dev Handoff (`dev`) | handing the design over to developers and testers: the dev seat of the board and the `dev-handoff` skill | when chosen |

Your team's satellites live in the project, in `satellites/<id>/`, the same shape.

## Two layers: the team's shelf and your launch

1. **The team's shelf, in git.** Every satellite folder in the project, and `.orbito/satellites.json`, the team's default choice: `{ "satellites": ["dev", "acme-research"] }`. Without that file every satellite is on.
2. **Your launch, on your computer.** `.orbito/local/satellites.json`: `{ "satellites": ["dev"], "off": ["acme-research"] }`. `satellites` adds satellites for you; `off` turns off, for you, some the team chose. It is never committed: the personal folder's own `.gitignore` keeps everything in it out of git. A mistake in it is a warning for you, never an error for the team.

What is on for you: the always-on ones, plus the team's choice, plus what you added, minus what you turned off. The orbit and Product Design cannot be turned off.

You can launch a satellite from the board in dev mode (its switch in the Satellites list) or by editing the file. The board writes only your `.orbito/local/satellites.json`, never the team's file. The satellite shows as **on its way** until the next update installs its skills and agents.

A satellite you turn off for yourself stays installed, because it is the team's: deleting committed files on your computer would be one careless commit away from deleting them for everyone. Your AI is told not to use it for your work.

## Scope: team or local

Everything has one scope:

- **team** (the default): committed to git, everyone gets it.
- **local**: only on this computer, never committed.

Two things are local: a satellite whose `satellite.json` says `"scope": "local"` (it needs `"schema": 2`, so an older Orbito refuses it instead of installing it where git would commit it), and whatever is on only because of your `.orbito/local/satellites.json`.

The update keeps everything local out of `git status`, in a block Orbito owns in `.git/info/exclude`:

```
# orbito: local satellites
/satellites/my-notes/
/.claude/skills/my-notes-summary/
# /orbito
```

It rewrites that block on every update and never touches the rest of the file or your `.gitignore`. To move a satellite between your computer and the team, change its `scope` and update again. A file git already tracks has to leave git by hand: `git rm --cached <path>`.

## Groups

A group shows several satellites as one, with moons. Product Design is a group of UX Design and UI Design. A group has no skills of its own: it is on exactly when all its members are, and naming it in a choice names its members. A member belongs to one group at most, and a group cannot be a member. Your team can make a group of its own satellites (`"members": ["acme-one", "acme-two"]`); it cannot add members to Orbito's groups.

## Four ways to make Orbito yours

From the lightest:

| You want to | Do this | What an update does with it |
|---|---|---|
| do something Orbito already does, your way (your language, your kit, your tracker) | **Team rules:** a `LOCAL.md` next to the Orbito skill, `.claude/skills/<skill>/LOCAL.md`. Every Orbito skill reads it first | never creates or changes it; if the skill goes, a copy is saved first |
| add work that belongs to one of Orbito's roles (a UX skill, an export for the tracker) | **An extension:** a satellite of yours with `"extends": "ux-design"` | installs it next to the satellite it extends; never changes your folder |
| add a new kind of work or people Orbito has no role for | **A new satellite** in `satellites/<id>/` | installs it like Orbito's; never changes your folder |
| do one of Orbito's roles differently through and through, or it does not suit you | **Your own version:** a copy of that Orbito satellite, changed, with `"replaces": ["ux-design"]` | leaves Orbito's out and installs yours in its place; never changes your folder, and tells you when Orbito's original has a new version |

The rule of thumb: change *how* Orbito does something → `LOCAL.md`; add to what an Orbito role does → `extends`; new people or new work → a new satellite; an Orbito role you want done your way through and through → your own version.

Never edit Orbito's skills or agents in place, in `.claude/` or in Orbito's folder. If someone does, the update keeps their version and puts Orbito's newer one in `.orbito/incoming/`, and `/orbito-update` merges the two with them, but every new version needs that merge again. `LOCAL.md` or your own version say the same without one.

**An extension** is on whenever the satellite it extends is, and the board shows its skills and agents inside that satellite, marked as your team's. It cannot use a name the parent already has, cannot be a group, cannot extend a group (extend one of its members, such as `ux-design`) and cannot extend another extension. It follows its parent, so it cannot be launched or turned off on its own.

### Your own version of an Orbito satellite

When UX Design (or any other of Orbito's satellites except the orbit) does not suit your team, make your own: copy its folder from Orbito's `satellites/ux-design/` to your project's `satellites/team-ux/`, change what you want, and say in `satellite.json` which one it takes the place of:

```json
{ "schema": 2, "id": "team-ux", "title": "Our UX", "replaces": ["ux-design"] }
```

- While your team has it on, Orbito's UX Design is not installed: your AI never sees two versions of the role. Your version may keep the names of Orbito's skills and agents (`wireframes`, `ux-designer`), and it should: Orbito's processes call the role by those names.
- Product Design stays on with your version as its moon, a satellite that needs UX Design is satisfied by yours, and the parts of the board Orbito's satellite switched on stay on (replace Dev mode, and the dev seat stays).
- It is your team's choice: it needs `"schema": 2`, it cannot be local, and in a project with `.orbito/satellites.json` its id goes in that list. One person cannot switch your version on or off for themselves. Turn it off for the team and Orbito's comes back by itself.
- It replaces single satellites: not the orbit (rules for Orbito itself go in `LOCAL.md`), not a group (replace `ux-design`, not `product-design`), and one satellite has one replacement at most. An extension of the satellite you replaced is turned off with a warning: put what it adds into your version.
- Orbito never changes your version. When Orbito's original changes, the update says so and where it is; `/orbito-update` compares the two with you and brings over only what you approve. If a new Orbito makes your version stop working, the update and the board say what is wrong, and your AI fixes your version.

### How the board marks Orbito's skills

In the Satellites list, each of Orbito's skills and agents in your project shows how it stands:

- **Official:** as Orbito ships it.
- **Your team's rules:** your team added a `LOCAL.md`, or changed the skill itself. An update keeps both.
- **New version:** Orbito has a newer version than the one installed. The next update brings it; if your team changed the skill, the new version waits in `.orbito/incoming/` instead, to compare.

Your own satellites have no state: they are yours, and an update only copies them from `satellites/<id>/` into `.claude/`.

### When a name clashes

An update never overwrites your work. If a future Orbito ships a skill or agent with a name one of yours already uses, the update stops before it touches a file and says which name to change. Start your satellite id and every skill and agent name with `team-` and that never happens: Orbito never ships a name with that prefix (see [COMPATIBILITY.md](../COMPATIBILITY.md)). A prefix of your own, like `acme-`, works too.

## A satellite Orbito retired
Orbito used to ship a `requirements` satellite (a business analyst, with the skills `user-stories`, `prototype-scope`, `value-proposition` and `requirements-sync`). It is gone: requirements stay in your team's tracker, and the first three skills now belong to UX Design, where the designer, with Claude, turns what the product manager brought into stories. `requirements-sync` became `tracker-notes`, which writes a plain description of a feature for a ticket on request. `orbito update` installs the skills from their new place and removes the old ones (a copy of any you changed, or that has a `LOCAL.md`, is saved first).

A project can still name `requirements`, and nothing stops: the id stays reserved, so a team satellite cannot take it.
- In `.orbito/satellites.json` or `.orbito/local/satellites.json`: ignored with a warning (UX Design is always on). Take it out of the file.
- `"extends": "requirements"`: your satellite extends UX Design instead, with a warning. Change the field.
- `"replaces": ["requirements"]`: nothing is replaced and your satellite stays an ordinary one, with a warning. If it has a skill named `user-stories`, `prototype-scope` or `value-proposition`, the update stops before it touches anything and tells you to give it another name (or put your rules in a `LOCAL.md` next to Orbito's skill).
- `"requires": ["requirements"]` and `"members": [...]`: `requires` is met by UX Design; a group leaves the id out. Both with a warning.

## Features: official only

Some of Orbito's satellites switch on a part of the interface: Dev Handoff switches on the dev seat of the board (the code behind each screen, measuring). This is a `features` field, honoured only for Orbito's own satellites. A team's satellite that declares one gets a warning and nothing is switched on: your satellites are data, never interface code.

If your team picked satellites in `.orbito/satellites.json` and wants the dev seat, add `dev` to the list, or let each developer launch it for themselves.

## In Docker

- The board sees your `satellites/` folder read-only, and writes only your `.orbito/local/satellites.json` (and the statuses and comments). It sits in your personal folder `.orbito/local/`, which the container mounts as a folder: it comes with every clone through its own `.gitignore`, so a fresh clone needs nothing first.
- The update runs in the `admin` container: `docker compose run --rm admin update` installs what is on without changing Orbito's version.
- `compose.yaml` belongs to the update, which rewrites it every time. Your own additions (another mounted folder, a port) go in `compose.override.yaml` next to it: Docker Compose merges it in by itself, and the update never touches it.
- The `admin` container never sees the project's git history, so it cannot write the block in `.git/info/exclude`. The update lists the local paths in its warnings instead: add them to `.git/info/exclude` yourself, or run the update once from the code.

More in [DOCKER.md](../DOCKER.md), "Satellites and your own additions".

## File reference

### `satellites/<id>/satellite.json`

| Field | Required | What |
|---|---|---|
| `schema` | no | the layout version: `1`, or `2` when the satellite uses `"scope": "local"` or `"replaces"`. An Orbito older than the schema refuses the satellite |
| `id` | yes | lowercase letters, digits and hyphens, starting with a letter, at most 48 characters; the same as the folder name; not one of Orbito's ids |
| `title` | yes | the name people see |
| `description` | no | one or two sentences: who it is for and what it brings |
| `always` | no | `true`: always on (Orbito's orbit and Product Design) |
| `requires` | no | ids of satellites it cannot work without; the board and the update say what to switch on |
| `members` | no | makes it a group of these satellites |
| `extends` | no | the id of one of Orbito's satellites this one adds to (team satellites only) |
| `scope` | no | `team` (default) or `local` (needs `"schema": 2`; team satellites only) |
| `replaces` | no | the ids of Orbito's satellites this one takes the place of (needs `"schema": 2`; team satellites only, never local, never with `extends`) |
| `features` | no | parts of the interface it switches on; Orbito's satellites only |

Unknown fields are ignored.

### Skills and agents

A skill is `skills/<name>/SKILL.md` (anything else in its folder, such as `references/`, is copied with it), with front matter:

```markdown
---
name: acme-test-cases
description: What it does. Use when …
orbito-kind: competence
---
```

`orbito-kind` is `competence` or `process`. A process has a `## Steps` table, `| # | Step | Role | Skill | Output | Gate |`, the same as Orbito's, and shows among the processes on `#/skills`. A gate that sends the work back to an earlier step ends with `↺ <step number>`, for example `audit clean ↺ 5`.

An agent is `agents/<name>.md`, with `name`, `description` ("Use for …"), `model`, `effort` and `skills` (the skills it preloads, usually with `orbito-workspace`), then a few lines on how it works.

### `.orbito/satellites.json` (committed)

```json
{ "satellites": ["dev", "acme-research"] }
```

The team's choice. Without the file, every satellite is on. A group's id stands for its members; extensions follow their parent and need no entry.

### `.orbito/local/satellites.json` (never committed)

```json
{ "satellites": ["acme-research"], "off": ["dev"] }
```

Your own launch. Never an always-on satellite in `off`, never an extension on its own.

### Written by the update

`.claude/skills/` and `.claude/agents/` (the installed copies: edit the satellite, not these), `.orbito/managed.json` (what the team's choice installed, with each satellite's scope, and the satellites your team replaced, with a fingerprint of Orbito's version to tell you when it changes), `.orbito/managed.local.json` (the same for what is on only on your computer, never committed), `.orbito/incoming/` (Orbito's newer versions of items your team changed), and the block in `.git/info/exclude`.

After any change to a satellite, run the update: `npx --no orbito update` installs what is on without moving Orbito to another version (`npm run update`, or `/orbito-update`, also fetches the newest Orbito first). If something is wrong, the update stops before it touches a file and lists what to fix; the board shows the same as problems.

## Ask your AI

Orbito's `build-satellite` skill walks your AI through these: it asks what you need, picks the lightest way, shows you the plan before creating anything, and checks the result.

- "Our team does <this work>, and Orbito has no role for it. Build us a satellite for it." (in your own words: who it is for, what they do, what should come out)
- "Our UX designer should also write usability test scripts. Add that to UX Design as our own extension."
- "Write all interface copy in Polish, with our glossary: add it as our team's rules for `ux-writing`."
- "Make me a satellite only for myself, kept out of git, that summarises client calls into `raw/`."
- "Turn on Dev Handoff just for me." / "Turn off Acme research for me."
- "Which satellites are on for me, and which only because of my own file?"
- "An Orbito skill says there is a new version. Show me what changed, and what our team changed."
- "Move our research satellite from my computer to the team."
- "We don't like Orbito's UI Design. Make our own version from it and use it instead."
- "Orbito says its UX Design has a new version. Compare it with ours and tell me what is worth bringing over."
- "After step 5 of the new-product process, our <role> should <do their part>. Add that to the process's rules."
