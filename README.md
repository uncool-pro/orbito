<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/orbito-wordmark-light.svg">
    <img src="assets/orbito-wordmark.svg" alt="Orbito" width="240">
  </picture>
</p>

# Orbito

Orbito turns your AI coding agent (Claude Code, Codex, Cursor or another) into an agent for your product trio: the product manager, the UX designer and the UI designer. Its skills are a product design process written down step by step — stories from your requirements, information architecture, flows, mockups, look & feel, design system, audits — and the mockups are code from the start. You describe the idea and make the decisions; the agent builds clickable mockups and keeps flows, screens and stories consistent (your requirements stay in your tracker). The whole trio sees it on one board.

> **Beta 0.9** — free and open source (MIT). It works, it still has rough edges, and it grows week by week: see [CHANGELOG.md](CHANGELOG.md).

## Who it's for
- **Product managers, product owners and business analysts** start from the requirements. Tell your AI agent what a feature must do: it writes the user stories and draws the first clickable screens. You check the flow on the board, then hand it to your designer with the open questions attached.
- **UX designers** take the flows and screens from there: information architecture, states, edge cases, audits. The board shows what changed and what waits for approval.
- **UI designers** own the look and the design system. Screens are built from the design system, and Orbito checks that they are, so a change to a component shows on every screen that uses it.

## Get started
You need an AI coding agent on a paid plan: [Claude Code](https://claude.com/claude-code), Codex, Cursor or another agent that can work in a folder. Orbito installs its skills where Claude Code reads them (`.claude/`), and other agents follow them too. Everything runs on your computer. Orbito runs in one of two ways, with the same project files:

- **In Docker, for client and company work:** the engine and its packages stay sealed in a container with no internet, and see only the project's design folders. Follow [DOCKER.md](DOCKER.md).
- **From the code, for trying it out or changing Orbito:** you need [Node.js](https://nodejs.org) 22.18 or newer and git; the packages run on your computer with your permissions. Follow the steps below.

**The easy way:** open your agent in the folder where you keep your projects and write:

> Install Orbito from https://github.com/uncool-pro/orbito and set up a new project for me.

Your agent follows the steps below and asks you only for the project's name, platform and language. Then:

1. Put everything you already have into the project's `raw/` folder, unsorted: an old site, brand files, texts, notes, screenshots.
2. Open your agent in the project folder and type **`/orbito-init`** (in an agent without slash commands: ask it to run Orbito's `orbito-init` command from `.claude/commands/`). From here Orbito leads: it sorts `raw/`, asks what kind of project this is and proposes the first step.
3. See the board: `npm run dev` in the project folder, then http://localhost:5190.

Later, `npm run update` in the project brings the newest stable Orbito (or ask your agent to "update Orbito"). Betas, for trying a version before it is stable: `npm run update -- --beta`; back to a given version: `npm run update -- --version 0.9.70`.

Not sure about the technical words? You do not need them. Tell your agent you are not a programmer, and it will explain each step and tell you what to click.

### The steps (for you, or for an agent installing Orbito for someone)
1. Clone Orbito into a folder that stays where it is — projects link to it, and updates come from it:
   ```sh
   git clone --branch v0.9.80 https://github.com/uncool-pro/orbito
   cd orbito
   npm ci
   node packages/cli/src/bin.ts use
   npm ci
   ```
   `use` moves the folder to the newest stable release (`--beta` for the newest beta): what is on `main` but not released yet stays out. The first `npm ci` is there because the command itself needs the packages; the second installs the dependencies of the release it moved to.
2. In the folder where the project should live, create it (ask the person for the name, the platform — `web`, `mobile` or `both` — and the language of the tool, `en` or `pl`; no other questions, the design questions come with `/orbito-init`):
   ```sh
   node orbito/packages/create/src/index.ts my-product --title "My product" --platform web --locale en
   ```
   It copies the project template, installs it, and checks it. Never move or rename the `orbito` folder afterwards.

   No git? Download the source code (zip) of [the newest release](https://github.com/uncool-pro/orbito/releases/latest), unpack it, rename the folder to `orbito` and carry on from `npm ci`. You still need Node.js. Such a folder cannot fetch updates by itself: `npm run update` then tells you how to replace it.
3. Tell the person to put their material into `my-product/raw/`, open their agent in `my-product/` and type `/orbito-init`.

## What you see
- **Board** (`#/board`) — every feature as a field of live screens laid out like the flows diagram (the main path in a row, states under their step, branches below), arrows drawn from the element that triggers them, statuses per feature, changes waiting for approval drawn in the place of the screen they replace (a switcher above the card flips between the versions, Compare opens before and after at full size). Drag to move · pinch or Ctrl + scroll to zoom · click a screen for its details · ▶ above it or a double click opens the prototype from there · Shift+1 to fit.
- **Flows** (`#/flows`) — the flows as a diagram (happy, alternative and error paths), drawn from the screens themselves, with dead ends and unreachable screens found for you.
- **Prototype** (`#/s/<screen>`) — click through the screens like the real product; a responsive web page has a switch in the top right corner to see it at desktop, tablet or phone size. Zoom it for a call with the island or Ctrl + + / − / 0 (Fit), and press Ctrl+\ to hide both side panels. **Export** in the top bar (or `npx --no orbito export --prototype`) downloads it as a zip of static files, the screens and their links in the view you chose (Approved or Latest), nothing of Orbito and no comments or notes: host them yourself or open `index.html` in a browser. Orbito does not host or share it.
- **Design system** (`#/ds`) — tokens with usage notes and contrast, components by atomic level with variants and where each is used, and the rule check (`npm run check:ds`).
- **Skills** (`#/skills`) — Orbito, the processes it runs, and the roles with their competences and models.

## Try the demo
In the `orbito` folder: `npm run dev`, then http://localhost:5190 — "Leafy", a fictional plant-care app (mobile and web screens, its own design system, a review version). `demo/` is also the structure of a finished project.

## How it works
Orbito (the lead) talks to you, picks a process that fits the project (a new product, a redesign, a landing page, a quick prototype) and calls a role for each step: UX designer, UI designer and design auditor, each with its own competences (skills). People decide; agents build, check and keep everything consistent. Details: [satellites/README.md](satellites/README.md); to add your team's own skills, agents and processes, or tune Orbito's without forking: [docs/satellites.md](docs/satellites.md); the words (satellite, mode, role, skill, step): [docs/glossary.md](docs/glossary.md); the conventions for people and agents: [CLAUDE.md](CLAUDE.md). For developers: [how the code is put together](docs/architecture.md), [how to contribute](CONTRIBUTING.md) and [security](SECURITY.md).

## Roadmap
Orbito grows with its skills: each skill is one part of the product design process, and the tool shows its results on the board. No dates; the order may change as the beta shows what people need most.

| Step | Skills | In Orbito |
|---|---|---|
| **Now · beta 0.9** (public) | user stories from the requirements you bring · value proposition · plain notes for your tracker · UX: information architecture, flows, mockups, interface and page copy · UI: look & feel, design system, hi-fi screens · audits (UX, UI, accessibility WCAG 2.2 AA) · rapid prototypes · landing pages exported as a static site | board with versions and statuses, flows diagram, clickable prototype, design-system catalog, automatic rule checks, skills map |
| **Next · tests in real projects** | the beta skills, improved after every piece of feedback | fixes from your reports |
| **1.0 · public release** | stable beta skills, step-by-step guide | one-command project start, demo application |
| **New skills · research and discovery** | discovery (problem, users, hypotheses) · interviews and synthesis · product demos with a narrated walk-through | research findings pinned to screens and flows |
| **Direction · product analytics** | analysis of data from the live product · input for the next version | product data next to the screens it is about |
| **Further future · local AI models** | part of the agent's work runs on your computer: fewer cloud tokens, fewer extra licences; worth it on stronger hardware (e.g. a GPU with 8 GB+ of memory, exact threshold to be tested) | choose what runs locally and what in the cloud |

A skill becomes stable only after it is tested on an example project.

## Feedback
Orbito keeps anonymous notes about the tool in your project's `feedback.md` (what worked, what did not); add your own. They are what the next versions are built from.

## Licence
The code is MIT (see `LICENSE`). The one exception is the demo's photos and font (`demo/public/photos/`, `demo/public/fonts/`): they keep their own licences, and MIT gives no rights to them (`demo/README.md`); delete the demo and everything left is MIT. The Orbito name and logo are not covered by the MIT licence: you may say your work uses or builds on Orbito, but a fork or another product needs a name and logo of its own.
