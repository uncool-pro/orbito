/**
 * `orbito check flows`: do the flows still match the project, and can the diagram be read?
 *
 * It loads `flows/*.flow.ts` and finds the screens by file name (`screens/**\/<id>.screen.tsx`, the title from its
 * `defineScreen`). The links between screens are found by rendering the screens, which the command line does not do, so
 * the check works on the structure alone: screens that no longer exist, states that point nowhere, layout hints for
 * screens that are not there, and the readability of the layout the structure gives (cards on top of each other,
 * arrows through cards, labels in the way). Warnings on the board come from the same code.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { checkFlows, screenName } from '@uncool-pro/orbito-core';
import type { DiagramWarning, Page, ReadabilityIssue } from '@uncool-pro/orbito-core';

export type FlowsReport = {
  pages: { key: string; warnings: DiagramWarning[]; issues: ReadabilityIssue[] }[];
  counts: { warnings: number; issues: number; info: number };
};

const walk = (dir: string, match: RegExp): string[] => {
  try {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);

      return statSync(path).isDirectory() ? walk(path, match) : match.test(name) ? [path] : [];
    });
  } catch {
    return [];
  }
};

/** Screen ids (the file name) and their titles, read from the files without running them. */
export const readScreens = (root: string): Map<string, string> => {
  const out = new Map<string, string>();

  for (const file of walk(join(root, 'screens'), /\.screen\.[jt]sx$/)) {
    const id = /([^/\\]+)\.screen\.[jt]sx$/.exec(file)?.[1];

    if (!id) continue;
    const title = /\btitle:\s*(['"`])((?:(?!\1).)+)\1/.exec(readFileSync(file, 'utf8'))?.[2];

    out.set(id, title ?? id);
  }

  return out;
};

export const readPages = async (root: string): Promise<Page[]> => {
  const pages: Page[] = [];

  for (const file of walk(join(root, 'flows'), /\.flow\.[jt]s$/).sort()) {
    const mod = (await import(pathToFileURL(file).href)) as { default?: Page };

    if (mod.default?.flows) pages.push(mod.default);
  }

  return pages;
};

export const checkProjectFlows = async (root: string): Promise<FlowsReport> => {
  const screens = readScreens(root);
  const pages = await readPages(root);
  const onPages = new Set(
    pages.flatMap((p) => p.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((s) => s.screen)])),
  );
  const report: FlowsReport = { pages: [], counts: { warnings: 0, issues: 0, info: 0 } };

  for (const page of pages) {
    const result = checkFlows({
      flows: page.flows,
      links: null,
      exists: (id) => screens.has(id),
      nameOf: (id) => screenName({ title: screens.get(id) ?? id }),
      elsewhere: (id) => onPages.has(id),
    });

    report.pages.push({ key: page.key, warnings: result.warnings, issues: result.issues });
    report.counts.warnings += result.warnings.filter((w) => w.severity === 'warning').length;
    report.counts.info += result.warnings.filter((w) => w.severity === 'info').length;
    report.counts.issues += result.issues.length;
  }

  return report;
};
