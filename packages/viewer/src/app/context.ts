import { createContext, useContext } from 'react';

import type { ComponentType, ReactNode } from 'react';

import type {
  Changes,
  ComponentDocs,
  DsReport,
  LinkMap,
  Project,
  ProjectProblem,
  SatelliteView,
  Screen,
  Team,
  TokenFile,
} from '@uncool-pro/orbito-core';

export type DsData = {
  tokens: TokenFile;
  css: string;
  report: DsReport;
  docs: ComponentDocs<ReactNode>[] /** design-system/fonts.css, if the project has one */;
  fonts?: string;
};

export type ViewerState = {
  project: Project<ComponentType>;
  problems: ProjectProblem[];
  ds: DsData;
  /** Orbito, its agents and their skills (from .claude/); `null` when the project has none. */
  team: Team | null;
  /** False in a static build: there is no dev server to change anything with (a person's launch needs it). */
  dev: boolean;
  /** The satellites and which are on for this person; `null` in a project an older Orbito set up. */
  satellites: SatelliteView[] | null;
  /** `.orbito/process.md` as text (which process the project follows, and how far it got); `null` without the file. */
  processState: string | null;
  /** The note next to each screen that has one (`<id>.why.md`), as text, by screen id. */
  notes: Record<string, string>;
  /** Links found by the probe; `null` while it runs. */
  links: LinkMap | null;
  /** The screens that lead to each screen (the links read the other way round); empty while the probe runs. */
  sources: Map<string, string[]>;
  /** The navigation most screens repeat (a tab bar, a menu); empty while the probe runs. */
  shared: Set<string>;
  /** The changes waiting for approval, worked out once for the project: every view asks this, never the flows itself. */
  changes: Changes;
  /** Every screen, by its id. */
  screens: Map<string, Screen<ComponentType>>;
  /** The name people call a screen by, or the id itself when there is no such screen. */
  nameOf: (id: string) => string;
};

export const ViewerContext = createContext<ViewerState | null>(null);

export const useViewer = (): ViewerState => {
  const v = useContext(ViewerContext);

  if (!v) throw new Error('orbito: viewer context missing');

  return v;
};
