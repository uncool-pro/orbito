/** What the panels of the shell share: the modes that are pages, the page of a screen, the panel icons. */
import type { ComponentType } from 'react';

import type { Page, Project } from '@uncool-pro/orbito-core';

import type { Mode } from '../routes';

/** Modes that are full pages of their own: no canvas island, no screen inspector. */
/**
 * A component or a foundation of the design system is a board (it pans, zooms and has the right panel); the rest of the
 * catalog is a page. The shell passes only a section the design system has (`dsBoard`), so a stale address is a page.
 */
export const isDsBoard = (section?: string) => !!section && section !== 'health';

/** The catalog section that is a board: a component the design system has, or a token group with tokens in it. */
export const dsBoard = (
  report: { components: { name: string }[]; tokens: Record<string, unknown[] | undefined> },
  section?: string,
) => {
  if (!section) return undefined;
  if (section.startsWith('tokens/'))
    return report.tokens[section.slice('tokens/'.length)]?.length ? section : undefined;

  return report.components.some((c) => c.name === section) ? section : undefined;
};

/** A view that is a page to read (no canvas, no right panel, no island), not a board to move around. */
export const isPage = (mode: Mode, dsSection?: string) =>
  (mode === 'ds' && !isDsBoard(dsSection)) || mode === 'satellites' || mode === 'settings';

/** The page a screen belongs to: the first page with a flow (or a version) that lists it. */
export const pageOfScreen = (project: Project<ComponentType>, id: string): Page | undefined =>
  project.pages.find((p) =>
    p.flows.some((f) => f.screens.includes(id) || (f.versions ?? []).some((v) => v.screens.some((s) => s.id === id))),
  );
