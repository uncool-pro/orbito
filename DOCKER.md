# Orbito in Docker

Written for two readers: the person deciding how to run Orbito, and the AI agent setting it up for them.

## Two ways to run Orbito, one Orbito

The code is the same. Only the way it runs differs, and a project's files are the same in both.

| | **Docker** (for commercial work) | **From the code** (for tinkering) |
|---|---|---|
| Who it suits | Client and company projects; anyone whose security team reviews tools | People who want to change Orbito itself, or use extra packages freely |
| You install | Docker | Node.js and git, then Orbito's packages with `npm install` |
| Where the packages run | Sealed in a container | On your computer, with your permissions |
| What the packages can reach | Only the project folders listed in `compose.yaml`, read-only, with no internet | Everything your user account can reach |
| Change Orbito's engine | No (the code is open: build your own image) | Yes |
| Extra npm packages in a project | Not available yet | Yes |
| "Show in Explorer", "Open in editor" | Not available | Yes |

**How to choose:** a project for a client or with confidential material → Docker. Trying Orbito out or working on Orbito → from the code. If unsure, ask the person which it is; do not choose for them.

## Why Docker

Orbito depends on about 80 npm packages. A package that gets taken over could run code with your permissions: read your keys, other clients' folders, and send them away. Orbito's packages are audited, but an audit only says they are clean today.

A container is a sealed box on your computer, with its own system and its own files. Orbito's image holds the engine and exactly the package versions from the lockfile, installed once when the image is built, without install scripts. Nothing is installed on your computer.

**What is inside, and under which licences.** Orbito's own code is MIT. Its npm packages are under permissive licences (MIT, ISC, BSD, Apache-2.0), plus `lightningcss` under MPL-2.0, used unchanged. The image is built on the official `node:24-trixie-slim` image (Node 24 LTS on Debian 13, without npm or other package managers once Orbito is installed), a small Debian system whose packages keep their own licences, some of them GPL or LGPL; they are the system's tools, not part of Orbito, and Debian publishes their sources. Every image carries a full list of what is inside (an SBOM): `docker buildx imagetools inspect ghcr.io/uncool-pro/orbito:latest --format '{{ json .SBOM }}'`.

**Where an image comes from.** Every released image is built by this repository's release workflow from the commit of its version, only after the tests pass and a vulnerability scan finds nothing high or critical that already has a fix, and it carries a signed record of that. Check it with the GitHub CLI: `gh attestation verify oci://ghcr.io/uncool-pro/orbito:<version> --owner uncool-pro`. Stable versions are also tagged `latest`; betas, for trying out before a stable release, `beta`.

## How it fits together

```
your computer                               containers
─────────────                               ──────────
Your agent ── edits ──> project folder ── read-only ──> renderer (no internet)
                                                            │
browser ── localhost:5190, this computer only ──> gate ─────┘
```

- **Your agent (Claude Code, Codex, Cursor…) stays outside.** It works on the project folder as usual and keeps its skills in `.claude/`. The renderer only reads the files and shows them; a change appears on the board by itself.
- **The renderer sees only what it needs**, read-only: `screens`, `flows`, `design-system`, `public`, `src`, `content`, `reviews`, `requirements`, `.claude`, `.orbito` and three config files. It never sees `raw/`, `.env`, `.git` or anything else on your computer. It can write four things, all set by you on the board: `.orbito/status.json` (statuses and stages) and `.orbito/settings.json` (the team's settings), both saved in the repository; the `.orbito/local/` folder, your own files, never committed (`settings.json`: your name and role; `models.json`: your model mode, from the switch at the foot of the left panel; `satellites.json`: the satellites you turned on or off for yourself); and the `comments/` folder (comments on screens, one file per comment). The two files are mounted each on its own and the update creates them if they are missing, since Docker would make a missing file into a folder; your own files are mounted as one folder, which is in git through its own `.gitignore` (nothing else in it ever is), so a teammate's clone has it, owned by them, and works at once. It knows the path of the project folder on your computer (`ORBITO_HOST_ROOT`, passed by compose) only to show and copy real paths in dev mode; it still cannot open anything outside what is mounted.
- **The renderer has no internet.** The gate is a few lines that pass your browser's connections to it, on this computer only.
- **The page in the browser cannot call other sites** (a Content Security Policy). So external fonts and images do not load: keep them in `public/` and `design-system/fonts.css`.

## Set up a new project

1. Install Docker ([Docker Desktop](https://www.docker.com/products/docker-desktop/) on Windows and Mac; check that its license fits your company) and start it.
2. In the folder where the project should live, in a terminal (PowerShell, or a Mac or Linux terminal):
   ```sh
   docker pull ghcr.io/uncool-pro/orbito:latest
   docker run --rm --network none -v "${PWD}:/work" -w /work ghcr.io/uncool-pro/orbito:latest create my-product --title "My product" --platform web --locale en
   ```
   Ask the person for the name, the platform (`web`, `mobile` or `both`) and the language of the tool (`en` or `pl`). No other questions: the design questions come with `/orbito-init`.
3. Tell the person to put their material into `my-product/raw/`, open their agent in `my-product/` and type `/orbito-init`.
4. Start the board in `my-product/`, then open http://localhost:5190:
   ```sh
   docker compose up -d
   ```

Linux only: files keep your user id, so set it first: `export ORBITO_UID=$(id -u) ORBITO_GID=$(id -g)`, and add `--user "$(id -u)"` to `docker run`.

## Every day

| What | Docker | From the code |
|---|---|---|
| Start the board | `docker compose up -d` | `npm run dev` |
| Stop the board | `docker compose down` | Ctrl+C |
| Design-system check | `docker compose run --rm tools check ds` | `npm run check:ds` |
| Flows check (the diagram of each page) | `docker compose run --rm tools check flows` | `npm run check:flows` |
| Type check | `docker compose run --rm tools typecheck` | `npm run typecheck` |
| One page as a static site | `docker compose run --rm export <screen-id>` (or set `site.screen` in `orbito.config.ts`) | `npm run export` |
| The clickable prototype as a zip | the board's **Export** button, or `docker compose run --rm export --prototype --out site/prototype.zip` | **Export**, or `npx --no orbito export --prototype` |
| Model mode | `docker compose run --rm admin models high` | `npx --no orbito models high` |

The board as a static site (`npm run build`) is available only from the code for now. The prototype's zip is static files for you to host or open in a browser; Orbito does not host or share it. In Docker the board builds it in the container's temporary folder and writes nothing into the project; from the command line it goes into `site/`, the one folder the `export` service may write.

## Update

Download the new image and let it refresh the project, in the project folder. `latest` is the newest stable version; for the newest beta use `beta`, for a given version its number (`0.9.70`, `0.9.80-beta.2`), in the first line. The versions there are: the [releases on GitHub](https://github.com/uncool-pro/orbito/releases) (a release's tag without the `v` is the image's tag), or `podman search --list-tags ghcr.io/uncool-pro/orbito` with Podman. Leave `compose.yaml` as it is: the update writes the new version into it.

In PowerShell (Windows):

```powershell
$env:ORBITO_UPDATE_IMAGE = 'ghcr.io/uncool-pro/orbito:latest'
docker pull $env:ORBITO_UPDATE_IMAGE
$env:ORBITO_IMAGE_DIGEST = docker inspect --format '{{index .RepoDigests 0}}' $env:ORBITO_UPDATE_IMAGE
docker compose run --rm admin update
docker compose up -d
```

In a Mac or Linux terminal:

```sh
export ORBITO_UPDATE_IMAGE=ghcr.io/uncool-pro/orbito:latest
docker pull "$ORBITO_UPDATE_IMAGE"
export ORBITO_IMAGE_DIGEST="$(docker inspect --format '{{index .RepoDigests 0}}' "$ORBITO_UPDATE_IMAGE")"
docker compose run --rm admin update
docker compose up -d
```

The update runs in the project's `admin` container, which has no network and never sees the project's git history, `raw/` or `.env` files (each one the project has is covered; added a new `.env` file since? the next update covers it too). It pins the exact image in `compose.yaml`: the version and the image's digest, so the number always means the same image.

Projects on 0.9.69 or older, and projects moving to Docker, have no such `admin` yet: the first time, run the update straight from the image, after the `docker pull` line:

```sh
docker run --rm --network none -v "${PWD}:/project" -e "ORBITO_IMAGE_DIGEST=$(docker inspect --format '{{index .RepoDigests 0}}' ghcr.io/uncool-pro/orbito:latest)" ghcr.io/uncool-pro/orbito:latest update
```

The update changes the same things as always (Orbito's skills, agents and commands in `.claude/`, `.orbito/models.json`, `.orbito/model-tools.json`, `.orbito/managed.json`) plus `compose.yaml`, which pins the new version. From 0.9.80 it also moves your own files from before (`.orbito/settings.local.json`, `.orbito/satellites.local.json`) into your personal folder `.orbito/local/`, and writes the folder's own `.gitignore` (`*`, `!.gitignore`): commit it once, and every clone has the folder. Your screens, flows and design system are not touched. `docker compose up -d` then restarts the board on the new version. Each project keeps the exact version number in its `compose.yaml` until you update it, so a team stays in step by committing that file, and going back is an update with the older number.

## Satellites and your own additions

A team's own satellites (skills and agents of its own) live in the project's `satellites/` folder, in git. The board sees that folder read-only, and the update installs their skills and agents into `.claude/`, as it does Orbito's. Switching a satellite on or off for yourself on the board changes only `.orbito/local/satellites.json`; the satellite is "on its way" until the next update installs it (`docker compose run --rm admin update`, or `/orbito-update`).

`compose.yaml` is managed by the update: every update rewrites it, and an edit of yours is reported and kept as a copy in `.orbito/backup/`. A team's own additions (another mounted folder, a port) go in `compose.override.yaml` next to it, which Docker Compose merges in by itself and the update never touches.

One thing the admin container cannot do: it never sees the project's git history, so it cannot add your local satellites to `.git/info/exclude`. The update then lists the paths in its warnings; add them there yourself, or run the update once from the code.

## Move an existing project to Docker

Run `docker pull` and the first-time update command above in the project folder. It adds `compose.yaml` and marks the project as running in Docker (`.orbito/runtime`). The project's `node_modules` is no longer used and can be deleted. To go back, write `local` into `.orbito/runtime` and run `npm install`.

## Podman instead of Docker

Orbito's image and `compose.yaml` work with Podman too. Every command in this guide stays the same with `podman` in place of `docker`: `podman pull …`, `podman run …`, `podman inspect …`, `podman compose up -d`, `podman compose run --rm admin update`.

- **`podman compose` needs a compose program.** Podman hands the command to `docker-compose` or `podman-compose`, whichever it finds; with neither installed it stops with a message. Install one of them (Podman Desktop offers it during its setup) and check that it runs from the same terminal. Installed but not found? It is in a folder this terminal does not know, often `~/.local/bin`: add that folder to `PATH`.
- **After a restart of the computer the board does not come back by itself.** Podman has no background service that restarts containers the way Docker Desktop does. On a Mac or Windows start Podman's machine first (`podman machine start`, or Podman Desktop), then `podman compose up -d` in the project folder.
- **Creating or updating a project on a Mac failed with `EACCES`.** Orbito 0.9.69 and the 0.9.70 betas up to beta 3 copied folders in a way Podman's shared folders on a Mac refuse, so the project was left half made. Use a newer version: for a half-made project, delete its folder and create it again; for an update, run it again.

## When something does not work

- **The board says `.orbito/status.json` or `.orbito/settings.json` "is a folder, not a file", and saving is refused:** the board started before that file existed (a project made before 0.9.80, or the file deleted), and Docker made an empty folder in its place. The board still opens, with this message. Stop it (`docker compose down`), run the update (`docker compose run --rm admin update`: it replaces each empty folder with the file), and start it again. A folder with files in it is never removed: move them away first.
- **Saving your name, role or model mode answers "This file is read-only here":** either the project's `compose.yaml` is older than its Orbito (run the update, then `docker compose up -d`), or, on Linux, Docker made your `.orbito/local/` folder for root (a clone from before the folder was committed with its own `.gitignore`). The update gives the folder back to you: `docker compose run --rm admin update`, then `docker compose up -d --force-recreate renderer`.
- **A status or a team setting changed by hand (or by your agent) in `.orbito/status.json` or `.orbito/settings.json` does not show on the board:** these two files are mounted each on its own, and a program that saves a file by writing a new one and putting it in place of the old one leaves the container with the old one. Restart the board (`docker compose restart renderer`). Orbito itself always writes them in place; your own files in `.orbito/local/` are mounted as a folder and do not have this problem.
- **The `docker` command is not found, though Docker Desktop is installed:** this window started before the installation and does not know the new path yet. Close it and open a new one. On Windows, your agent can also find the command in `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin` or `C:\Program Files\Docker\Docker\resources\bin`.
- **Docker says it cannot connect:** Docker Desktop is closed, or still starting. Open it and wait for "Engine running".
- **Windows asks for administrator rights or a restart while Docker is being installed:** that is the first start of WSL, the small Linux Docker runs on. It happens once. On a company computer it may need your IT department.
- **Port 5190 is taken, or the board shows another project:** another project's board is running. `docker compose down` there, or stop `npm run dev`. Note that `npm run dev` and the container can both start at once without an error, and the browser then shows only one of them.
- **A font or a picture is missing on the board:** it comes from the internet, and the board in a container loads nothing from other sites. The board says so when `design-system/fonts.css` or `index.html` loads from another site. Put the file in `public/` (a font in `public/fonts/`) and point to it from your own folder: `@font-face { font-family: 'Manrope'; src: url('/fonts/Manrope.woff2') format('woff2'); }` in `design-system/fonts.css`, instead of an `@import` from Google Fonts.
- **`tools update` stops with "Read-only file system":** the update writes the whole project, which only the `admin` service mounts writable: `docker compose run --rm admin update` (see Update).
- **"cannot resolve" for a package:** the project imports a package that is not in the image. Build it from the design system instead, or use the "from the code" way.
- **A folder outside the list in `compose.yaml`:** if screens import from another top-level folder, add it to `volumes` of `renderer` and `tools`, read-only. The next update reports your edit and keeps a copy in `.orbito/backup/`.

## For the agent

The person may not be technical. Say what is happening in plain words, one step at a time, tell them exactly what to click, and do not ask about things you can check yourself. Installing Docker Desktop and changing system settings is theirs to do: give them the link, wait until they say it is open, then carry on.

Check `.orbito/runtime` at the start of a session. If it says `docker`:

- Use the Docker commands from "Every day" wherever a skill or document says `npm run …` or `npx --no orbito …`.
- No `docker` command, but `podman` works: the person uses Podman. Use the same commands with `podman` (see "Podman instead of Docker").
- Never run `npm install`, `npm run dev` or `npx` in the project.
- To update, use the commands in "Update", in full.
- If the person wants a package the image does not have, do not work around it: say so and offer to build it in the design system.

Without that file, or if it says `local`, the project runs from the code.
