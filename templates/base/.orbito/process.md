# Design process

The state of this project's design process. Claude reads it at the start of every session and updates it whenever a phase starts, a decision is made or something is approved. People can edit it too.

## Now
Rewritten by Orbito at the end of every session, and before it hands work to agents, in at most 15 lines: where the project stands, what is running or waiting, the next step, and what the person has to decide. Whoever opens the project next (a colleague, or you after a break) starts here.

_Nothing yet._

## Project
- Name: {{title}}
- Type: _not set_ (new product · existing product or redesign · landing page · quick prototype)
- Lead: Orbito
- Platforms: {{viewport}}
- Created: {{date}}

## Strategy
Written by Orbito after the kickoff and revised when the project changes course: the goal, what exists and how good it is, which parts of the process this project needs and in what depth, what is skipped and why, risks, decisions expected from the person.

_Not written yet._

## Phase
Current: **0 · Kickoff not done** — run `/orbito-init` in your AI agent.

| # | Phase | Status | Approved by / when |
|---|---|---|---|
| 0 | Kickoff: product, people, platforms, sources | to do | |
| 1 | Context and requirements | to do | |
| 2 | Look & feel (new product only) | to do | |
| 3 | Design system | base kit, not styled yet | |
| 4 | Information architecture and flows | to do | |
| 5 | Screens | to do | |

## Process progress
Where the project stands in its process, kept current by Orbito; the board draws the process from it. Under the `Process:` line, one line per step number from the process's Steps table, such as `- 3: current` or `- 1: done — approved by Anna, 2026-12-01`; the statuses are todo, current, done and skipped (with the reason after a dash). A step without a line is todo.

Process: _not chosen yet_

## Sources
What already exists and where (visual guidelines, existing screens, component code, Figma, requirements, documents). The material dropped into `raw/` is listed item by item in `.orbito/sources.md` by the kickoff. Nothing yet.

## Decisions
Dated, one line each: what was decided, by whom, why. A longer argument goes into a file (a review, a note under `.orbito/`) that the line links to. When this section passes about 30 lines, move the older entries to `.orbito/decisions-archive.md` and leave one line here that says so.
