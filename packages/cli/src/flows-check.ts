/**
 * `orbito check flows`: do the flows still match the project, and can the diagram be read?
 *
 * It loads `flows/*.flow.ts` and finds the screens by file name (`screens/**\/<id>.screen.tsx`, the title from its
 * `defineScreen`). The links between screens are found by rendering the screens, which the command line does not do, so
 * the check works on the structure alone: screens that no longer exist, states that point nowhere, layout hints for
 * screens that are not there, and the readability of the layout the structure gives (cards on top of each other,
 * arrows through cards, labels in the way). Warnings on the board come from the same code.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { checkFlows, diagramInputFor, screenName } from '@uncool-pro/orbito-core';
import type { DiagramWarning, Page, ReadabilityIssue } from '@uncool-pro/orbito-core';

import { insideForReal, walkFiles } from './files.ts';

export type FlowsReport = {
  pages: { key: string; warnings: DiagramWarning[]; issues: ReadabilityIssue[] }[];
  counts: { warnings: number; issues: number; info: number };
  /** The links between screens are not read here, so neither are the arrows they make and their labels: the board checks those. */
  links: 'not-checked';
};

/** What the command line leaves to the board, said with every report. */
export const LINKS_ON_THE_BOARD =
  'Links between screens are not checked here: the command line does not render screens. The arrows they make and their labels are checked on the board: in Flows, "Notes for your AI" at the bottom of the right panel (the person opens it and copies the list for you).';

/** Screen ids (the file name) and their titles, read from the files without running them. */
export const readScreens = (root: string): Map<string, string> => {
  const out = new Map<string, string>();

  for (const file of walkFiles(root, join(root, 'screens'), { match: /\.screen\.[jt]sx$/ })) {
    const id = /([^/\\]+)\.screen\.[jt]sx$/.exec(file)?.[1];

    if (!id) continue;
    const title = /\btitle:\s*(['"`])((?:(?!\1).)+)\1/.exec(readFileSync(file, 'utf8'))?.[2];

    out.set(id, title ?? id);
  }

  return out;
};

export const readPages = async (root: string): Promise<Page[]> => {
  const pages: Page[] = [];

  // the files are run, so only project files: a link out of the project is never followed, and a loop ends
  for (const file of walkFiles(root, join(root, 'flows'), { match: /\.flow\.[jt]s$/ }).sort()) {
    if (!insideForReal(root, file)) continue;
    const mod = (await import(pathToFileURL(file).href)) as { default?: Page };

    if (mod.default?.flows) pages.push(mod.default);
  }

  return pages;
};

export const checkProjectFlows = async (root: string): Promise<FlowsReport> => {
  const screens = readScreens(root);
  const pages = await readPages(root);
  const report: FlowsReport = { pages: [], counts: { warnings: 0, issues: 0, info: 0 }, links: 'not-checked' };

  for (const page of pages) {
    const result = checkFlows(
      diagramInputFor(pages, page, {
        links: null,
        exists: (id) => screens.has(id),
        nameOf: (id) => screenName({ title: screens.get(id) ?? id }),
      }),
    );

    report.pages.push({ key: page.key, warnings: result.warnings, issues: result.issues });
    report.counts.warnings += result.warnings.filter((w) => w.severity === 'warning').length;
    report.counts.info += result.warnings.filter((w) => w.severity === 'info').length;
    report.counts.issues += result.issues.length;
  }

  return report;
};
