# Alpha only: remove before any public release

The measuring page `#/perf` lives only in the private alpha: it was built to measure a person's own project on their own computer (numbers only, no content) so we can rebuild its load shape synthetically and make the board faster. It is not a feature people should see. Delete all of this before a beta or stable release:

- `packages/viewer/src/perf/` (the whole folder: `route.ts`, `drive.ts`, `collect.ts`, `stats.ts`, `PerfView.tsx`): the route, the counters and the panel.
- `packages/viewer/src/styles/perf.css`: the panel's styles.
- `packages/viewer/src/viewer.css`: the line `@import "./styles/perf.css";`.
- `packages/viewer/src/app/routes.ts`: the `{ view: 'perf'; pageKey?: string }` member of `Route` (with its comment) and the `if (view === 'perf') …` line in `parseRoute` (with its comment).
- `packages/viewer/src/app/App.tsx`: the two imports from `../perf/` and the `if (route.view === 'perf') { … }` branch (with its comment).
- `packages/viewer/test/perf.test.ts`: the unit tests of the pure parts.
- `e2e/perf.spec.ts`: the end-to-end test of the page.
- The board's motion experiment (Jakub, 10.12.2026: in the alpha he tries ways to draw the board while it moves and judges how it feels; a look kept for good is his decision and goes through the stable-core rules): `packages/viewer/src/board/motion.ts`, its three lines in `board/useBoardCamera.ts` (the import, `motionOf` and `motion.moved` / `motion.release`), the picker in `perf/PerfView.tsx` (`MOTION_LABEL` and the `<label className="pd-perf__motion">`), `motion` in `perf/collect.ts`, `.pd-perf__motion` in `styles/perf.css`, `packages/viewer/test/motion.test.ts` and the `--motion` option of `scripts/perf/measure.ts`.
- This file.

Then run `npm run typecheck`, `npm run lint`, `npm test` and the e2e suite; `grep -rn "ALPHA ONLY" packages e2e` must find nothing.
