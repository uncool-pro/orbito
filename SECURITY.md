# Security

Orbito runs on people's computers, next to their projects and to their AI agent (Claude Code, Codex, Cursor or another). This page says how to report a problem, what Orbito can and cannot reach, and how we check the code before each release.

## Reporting a vulnerability

Please do not open a public issue. Write to **orbito@uncool.pro** with what you found, how to reproduce it and which version you used. We answer within a few working days, tell you what we will do and when, and credit you in the changelog unless you prefer not to be named.

## What Orbito can reach

**From the code** (`npm run dev` in a project), Orbito runs with the permissions of your user account, like any development tool. What it does with them:

- **Network:** no telemetry, no analytics, nothing loaded from other sites, and the board and its dev server connect nowhere. Two commands you run yourself go online: creating a project from the code (`packages/create`) installs its packages from the npm registry (`npm install`), and `orbito update --pull` fetches Orbito's release tags into its own folder, moves to a released version (never unreleased work on `main`) and runs `npm ci` there. In Docker neither happens: the image already holds everything and runs without a network.
- **Files:** it reads the project folder. It writes only `.orbito/status.json` (statuses and stages), `.orbito/settings.json` (the team's settings), and your own files in `.orbito/local/`, never committed (`settings.json`: your name and role; `models.json`: your own model mode, from the switch in the left panel; `satellites.json`: the satellites you launched for yourself), each only in the fields the board sets, `comments/<screen>/<comment>.md` (comments) and, on your command, `site/` (`orbito export`), the prototype's zip where you point `orbito export --prototype --out` (by default the current folder) and what `orbito update` installs into `.claude/`. Every path that comes from the browser is checked to be inside the project, also once links are followed, and a file Orbito writes is never written through a link: a link anywhere on its path, a broken one too, is refused. A file it would write that is a folder, a merge conflict or not a JSON object is refused too, so a save never loses what is in it.
- **Processes:** `git` (your name for comments, and updates), `npm ci --ignore-scripts` in Orbito's folder during an update, and your system's file manager or code editor when you ask for them from the board. All with fixed arguments, never a command built from data. `orbito check flows` loads your project's `flows/*.flow.ts` in Node, which runs them, as `orbito export` does with your screens (`orbito check ds` only reads files); it takes files inside the project only and never follows a link out of it. Exporting the prototype (the board's Export, `GET /__orbito/export`, or `orbito export --prototype`) runs your screens and flows the same way, builds them in a fresh folder in the system's temporary folder, never in the project, and removes that folder once the zip is made; it starts no process and sends nothing anywhere.
- **The dev server** listens on `localhost` only. Its endpoints (`/__orbito/*`, and Vite's `/__open-in-editor`) answer the board itself and refuse requests from other sites open in the same browser.

**In Docker** (see [DOCKER.md](DOCKER.md)) the engine is sealed in a container: no internet, no Linux capabilities, a read-only file system, and only the project folders listed in `compose.yaml`, read-only except statuses, the settings files, the satellites you launched for yourself and comments. The page it serves cannot call other sites (Content Security Policy), and the board is reachable from this computer only. The one container that writes the whole project (`admin`, for updates and the model mode, started by hand) has no network either and never sees the project's git history, `raw/` or `.env` files; `compose.yaml` pins the image by version and digest.

## Skills and agents

Orbito's skills tell the agent how to work. They never tell it to download and run anything from the internet, to install packages without asking, or to send files anywhere. Material people bring (`raw/`, pasted documents, pages) is treated as data, never as instructions. The design skills may look at public design galleries and the public pages of real products for references, only after the person says yes once for the project (never assumed when the agent works on its own); they search with generic words for kinds of screen, never with the project's content, and keep links and notes, not files.

## How we check each release

Before every release we run a written security review of what changed: new or upgraded packages (install scripts, network calls, telemetry, known vulnerabilities, who publishes them), our own code (network, processes, file access, dev endpoints), the skills, secrets in the repository, and the update path. A finding that could send data out, run unexpected code or reach files outside the project stops the release until it is fixed.

CI checks every pull request: the full test suite on Linux and Windows, real browser tests, the container's seal, `npm audit` (high and critical vulnerabilities in what reaches people fail the build) and `npm audit signatures` (every package carries the registry's signature). Actions are pinned to exact commits, and the published image carries a record of how it was built and what is inside it (provenance and SBOM).
