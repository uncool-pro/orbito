// What the sealed board in a container refuses to load: its page may talk to no other site (docker/serve.mjs, the CSP),
// so a typeface or style sheet a project takes from the web is blocked there, and the screens quietly fall back to
// another font. Orbito never changes how a screen looks: such a load is a problem on the board, with the fix.
import type { ProjectProblem } from '@uncool-pro/orbito-core';

import { readProjectText } from './files.ts';

/** The files a project names its typefaces and style sheets in, as the board loads them. */
const FILES = ['design-system/fonts.css', 'index.html'];

/** The sites a text loads from: `@import`, `url()` and `<link href>` that point to another site. */
export const outsideSites = (text: string): string[] => {
  const found = new Set<string>();
  const loads = new RegExp(
    [
      /@import\s+(?:url\()?\s*["']?(?:https?:)?\/\/([^/"')\s]+)/.source,
      /url\(\s*["']?(?:https?:)?\/\/([^/"')\s]+)/.source,
      /<link\b[^>]*\bhref\s*=\s*["']?(?:https?:)?\/\/([^/"'\s>]+)/.source,
    ].join('|'),
    'gi',
  );

  for (const m of text.matchAll(loads)) {
    const host = m[1] ?? m[2] ?? m[3];

    if (host) found.add(host.toLowerCase());
  }

  return [...found];
};

/** A problem for each of those files that loads something from another site, only where the board is sealed. Never throws. */
export const sealedProblems = (root: string, sealed = !!process.env.ORBITO_CONTAINER): ProjectProblem[] =>
  sealed
    ? FILES.flatMap((file) => {
        const sites = outsideSites(readProjectText(root, file) ?? '');

        return sites.length
          ? [
              {
                level: 'warning' as const,
                file,
                message: `loads from ${sites.join(', ')}, which the board in a container blocks (it talks to no other site), so the screens show another font: put the font files in public/fonts/ and point an @font-face in design-system/fonts.css at /fonts/… (DOCKER.md, "Fonts")`,
              },
            ]
          : [];
      })
    : [];
