# Contributing to Orbito

Thank you for looking. This page is for anyone changing Orbito's code: how to set it up, what is checked, and the few rules that keep it easy to work on. How the parts fit together: [docs/architecture.md](docs/architecture.md).

## Set up

You need Node.js 22.18 or newer, git, and Chrome for the browser tests.

```sh
git clone https://github.com/uncool-pro/orbito
cd orbito
npm ci
npm run dev        # the demo project on http://localhost:5190
```

There is no build step: Node and Vite run the TypeScript sources directly.

## Checks

| Command | What it checks | Runs in CI |
|---|---|---|
| `npm run typecheck` | types of every package, the tests, the demo, the template and the Docker scripts | yes |
| `npm run lint` | Biome: lint rules and formatting (`npm run format` formats everything) | yes |
| `npm test` | unit tests (Vitest) | yes, Linux and Windows, Node 22.18 and 24 |
| `npm run check:ds` | the design-system rules on the demo (`-w template-base` for the template) | yes |
| `npm run build` | the demo builds as a static site | yes |
| `npm run test:e2e` | real clicks in Chrome, and the whole road of a new project | yes |
| `ORBITO_IMAGE=orbito:dev npx playwright test e2e/docker.spec.ts` | the image works and its seal holds (after `docker build -t orbito:dev .`) | yes |
| `npm audit` | known holes in every package, dev ones too (the image runs Vite and its plugins) | yes, high and critical fail the build |

Before you open a pull request: `npm run typecheck`, `npm run lint`, `npm test` and `npm run check:ds` pass, and you have looked at the board in the browser.

## Performance

The board has to stay smooth on projects with hundreds of screens. Measure a change that touches it:

```sh
node scripts/perf/big-project.ts          # the demo copied 24 times: 360 screens in .tmp-perf/big
node scripts/perf/measure.ts --label before
# make the change
node scripts/perf/measure.ts --label after
```

It prints the time until the arrows are drawn and, for each part of a fixed camera route (fit, the whole page swept left and right, pan, zoom out, pan far, zoom in, hover), the main thread's time and the frames: `stutters` are gaps over 50 ms between frames the page saw, `shownStutters` between pictures the GPU put on the display. A laptop window hides what a big display shows: measure with `--headed --width 2200 --height 1200 --scale 2` too, where far more screens are in view at once. Runs differ by up to a fifth, so compare runs made one after the other, and keep a change only when the numbers show it. `--dump <part>` lists what the browser spent that part on.

## Code style

Biome formats the code and checks it with its recommended rules (`biome.json`); your editor can run it on save. A rule is never silenced without a reason: a `// biome-ignore <rule>: <why>` comment says why this place is right as it is. A few rules are switched off on purpose:

- `noNonNullAssertion`: with `noUncheckedIndexedAccess` on, `!` marks a lookup the code has just made sure of.
- `noDescendingSpecificity`: the styles are written per view, one block per element; the order of blocks follows the view, not specificity.
- `useIterableCallbackReturn`: short `forEach((x) => set.add(x))` callbacks are used on purpose; TypeScript checks what they are given.
- Some accessibility rules in the design systems of the template and the demo: those components draw controls in mockups (a checkbox, a tab) and carry the role for the accessibility audit, but are not operated from the keyboard.

The commit that formatted the whole codebase is listed in `.git-blame-ignore-revs`: `git config blame.ignoreRevsFile .git-blame-ignore-revs` makes `git blame` skip it.

## Rules

- **The stable core is fixed, not redesigned.** The board layout, the flows graph, the camera and input, link detection, the screen frames, the file convention and `orbito update` are what people's projects depend on. A fix there comes with a test that fails without it. A change of behaviour (a default, a gesture, a file format) needs the maintainer's agreement first, a "Changed" entry in the changelog saying what people must do, and, if it would break existing projects, a migration in `orbito update`.
- **What people's projects and satellites depend on is listed in [COMPATIBILITY.md](COMPATIBILITY.md).** Read it before changing a file format, an exported name, a CLI flag or a skill's front matter; the lists of exported names are pinned by tests, and a change to them needs a line there.
- **Orbito never changes how a screen looks.** It scales, moves and frames people's screens; it never touches what is inside them. No style of the viewer may match an element inside a project's own content (marked `data-pd-content`), that content inherits no text style from the panel around it, and no effect is dropped to make the board faster, except the blur behind frosted glass below 50% zoom, where a board is for moving around (`packages/viewer/src/board/detail.ts`). `e2e/untouched-screens.spec.ts` checks all three in Chrome: an update of Orbito must not restyle anyone's designs.
- **Boundaries between packages.** `core` never imports React or the DOM; `runtime` never imports `viewer`; a package uses another through its name (`@uncool-pro/orbito-core`), never through a path into its folder.
- **Anything that comes from outside is checked where it enters.** A path from the browser or from a project file goes through `insideForReal` (`packages/cli/src/files.ts`); a file that is written, or whose content reaches the board or a build, also goes through `safeProjectFile` (no link anywhere on its path); a walk over a project folder uses `walkFiles`; a request body is a JSON object of bounded size; an id that becomes a file name cannot be `.` or `..`. Processes are started with an argument list, never a string built from data.
- **No new dependency without a reason.** Every package that reaches people's computers is one more thing to trust. Ask first whether a few lines of our own would do. A new or upgraded dependency goes through the security checklist in [SECURITY.md](SECURITY.md).
- **No network.** Orbito never calls anything outside the person's computer: no telemetry, no fonts or scripts from other sites. The exceptions are commands people run themselves: `orbito update --pull` and `orbito use`, which fetch Orbito's release tags into its own folder, and creating a project from the code, which installs its packages from npm.
- **Comments say why.** The code says what it does; a comment explains the reason, the trap it avoids, or the behaviour a person sees. Plain words, full sentences, no ticket numbers.
- **Interface:** every colour, radius and shadow is a `--pd-*` token in `packages/viewer/src/styles/base.css`; icons come only from `packages/viewer/src/app/icons.tsx`; the tooltip of an icon button is `data-tip` next to `aria-label`, not `title` (`packages/viewer/src/app/Tooltips.tsx`); addresses are built only in `packages/viewer/src/app/routes.ts`.

## Changes and releases

- Every change goes through a branch and a pull request with green CI; nothing is pushed to `main` directly. One pull request per change, with what it changes for people and how you checked it.
- Every change people notice gets a line under `## Unreleased` in [CHANGELOG.md](CHANGELOG.md), written for the people who use Orbito: what changes for them and what, if anything, they must do. CI checks it: a pull request that touches `packages/`, `satellites/`, `templates/`, `docker/` or the `Dockerfile` without a changelog line fails, unless the maintainer adds the label `no-changelog` (for changes nobody notices).
- Only the maintainer releases, and always through a pull request: `node scripts/release/prepare.ts beta|stable [--minor]` sets the version (`0.9.70-beta.1`, then `0.9.70`), dates the changelog for a stable release and opens the release pull request. Merging it releases: once CI is green on the merged commit, `.github/workflows/release.yml` tags it, builds the image, scans it (a high or critical vulnerability with a fix stops the release), pushes it with an SBOM, signs its provenance, and writes the GitHub Release from the changelog. A beta is a pre-release and the `beta` image; a stable version is `latest`. A tag pushed by hand publishes nothing.

## Sign your commits (DCO)

Every commit carries a sign-off line, the [Developer Certificate of Origin](https://developercertificate.org/): by adding it you state that you wrote the change, or otherwise have the right to give it to the project under its licence. Add it with `git commit -s`, which appends:

```
Signed-off-by: Your Name <you@example.com>
```

The name and email must match the commit's author. CI checks every commit of a pull request and fails on one without it; to fix the last commit, `git commit --amend -s`, for several, `git rebase --signoff main` and push again.

## Licence

Orbito is MIT, all of it, and stays so: contributions go to this repository under the same licence, never under another one. By contributing you agree that your contribution is released under the MIT licence of the project. The Orbito name and logo are not covered by it (see the README).
