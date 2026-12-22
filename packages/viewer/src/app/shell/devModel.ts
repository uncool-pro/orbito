/**
 * What the Dev panel works out about one screen, apart from drawing it. Pure, so it is tested without a browser.
 */
import type { DsComponent, DsIssue } from '@uncool-pro/orbito-core';

/**
 * The design-system components a screen is built with, as one list by name: a designer looks a component up by what it
 * is called, as on the pages of a library, not by its atomic level (that stays the folder it lives in). A name the
 * report does not know (a component renamed since the last check) is left out: there is nothing to link it to.
 */
export const builtWith = (names: readonly string[], components: readonly DsComponent[]): DsComponent[] =>
  [...new Set(names)]
    .flatMap((n) => components.filter((c) => c.name === n))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));

/** What `check:ds` found on this screen: errors and warnings. Info entries (a marked exception) are not problems. */
export const issuesOnScreen = (issues: readonly DsIssue[], screenId: string) => {
  const mine = issues.filter((i) => i.screen === screenId);
  const errors = mine.filter((i) => i.severity === 'error').length;
  const warnings = mine.filter((i) => i.severity === 'warning').length;

  return { errors, warnings, count: errors + warnings };
};

type Coded = { id: string; code?: string; title: string };

/** A state as a flow declares it for the flows diagram: `screen` is another look of the step `of`. */
export type DeclaredState = { screen: string; of: string };

/**
 * The screens that are states of this one. What the flows declare comes first (`states: [{ screen, of }]`, the same
 * data the flows diagram draws from): the step, then its states in the order they are declared. A project that declares
 * none for this screen may still name them by code: a code that continues another screen's code after a dash (`PL-01`
 * with `PL-01-E`, `PL-01-L`) is a state of it, listed in code order. Seen from the step or any of its states the list is
 * the same; `[]` when this screen has no states and is none itself.
 */
export const stateScreens = <S extends Coded>(
  screen: S,
  screens: Iterable<S>,
  declared: readonly DeclaredState[] = [],
): S[] => {
  const all = [...screens];
  const byId = new Map(all.map((x) => [x.id, x]));
  const step = declared.find((d) => d.screen === screen.id)?.of ?? screen.id;
  const ofStep = [...new Set(declared.filter((d) => d.of === step).map((d) => d.screen))];
  const base = byId.get(step);
  const named = ofStep.flatMap((id) => byId.get(id) ?? []);

  if (base && named.length > 0) return [base, ...named];

  return statesByCode(screen, all);
};

const statesByCode = <S extends Coded>(screen: S, all: S[]): S[] => {
  if (!screen.code) return [];
  const coded = all.filter((s): s is S & { code: string } => !!s.code);
  const baseCode = coded.find((s) => screen.code?.startsWith(`${s.code}-`))?.code ?? screen.code;
  const base = coded.find((s) => s.code === baseCode);
  const states = coded.filter((s) => s.code.startsWith(`${baseCode}-`)).sort((a, b) => a.code.localeCompare(b.code));

  return base && states.length > 0 ? [base, ...states] : [];
};
