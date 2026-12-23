/**
 * Which design-system component an element of a screen belongs to: the question a designer asks when she clicks a button
 * in Dev Handoff ("is this our Button, and which one?"). Read from React's own tree, read-only: the element's fiber, then
 * up through its owners to the nearest component whose name is one of the design system's. Nothing on the screen is
 * changed, marked or rendered again.
 *
 * The walk is pure (`dsComponentOf`, given anything shaped like a fiber), so it is tested without a browser; only
 * `dsComponentOfElement` touches the DOM, to find the fiber React keeps on the element.
 */

/** The parts of a React fiber read here. React's own field names; nothing else is relied on. */
export type FiberLike = {
  type?: unknown;
  memoizedProps?: unknown;
  stateNode?: unknown;
  return?: FiberLike | null;
};

export type DsComponentMatch = {
  /** The nearest design-system component the element is part of (`Button`). */
  name: string;
  /** Its `variant` prop when the screen passes one as text (`secondary`); a variant taken by default is not known here. */
  variant?: string;
  /** The design-system components further out that it sits in, nearest first (`ListItem`, `Card`). */
  inside: string[];
};

/** The name React shows for a component type: a function's own name or `displayName`, through `memo` and `forwardRef`. */
export const typeName = (type: unknown, depth = 0): string | undefined => {
  if (depth > 3) return undefined;
  if (typeof type === 'function') {
    const f = type as { displayName?: unknown; name?: unknown };

    return (typeof f.displayName === 'string' && f.displayName) || (typeof f.name === 'string' && f.name) || undefined;
  }
  if (type && typeof type === 'object') {
    const o = type as { displayName?: unknown; type?: unknown; render?: unknown };

    if (typeof o.displayName === 'string' && o.displayName) return o.displayName;
    if (o.type) return typeName(o.type, depth + 1); // memo
    if (o.render) return typeName(o.render, depth + 1); // forwardRef
  }

  return undefined;
};

/**
 * Walks from a fiber up to the root, or to `boundary` (the element that holds the screen, so the viewer's own components
 * around it are never taken for the project's), and names the design-system components on the way. `levels` says which
 * names are the system's and at what level; templates are left out, as a whole layout says nothing about the element
 * picked in it. `null` when the element is in none of them.
 */
export const dsComponentOf = (
  start: FiberLike | null | undefined,
  levels: ReadonlyMap<string, string>,
  boundary?: unknown,
): DsComponentMatch | null => {
  const found: { name: string; props: unknown }[] = [];
  let steps = 0;

  for (let f = start; f && steps < 2000; f = f.return, steps++) {
    if (boundary && f.stateNode === boundary) break;
    if (typeof f.type === 'string' || f.type == null) continue;
    const name = typeName(f.type);

    if (!name || !levels.has(name) || levels.get(name) === 'templates') continue;
    const last = found.at(-1);

    // `memo(forwardRef(…))` is two fibers of one component with the same props: one entry
    if (last && last.name === name && last.props === f.memoizedProps) continue;
    found.push({ name, props: f.memoizedProps });
  }

  const [first, ...rest] = found;

  if (!first) return null;
  const variant = (first.props as { variant?: unknown } | null | undefined)?.variant;

  return {
    name: first.name,
    ...(typeof variant === 'string' && variant.trim() ? { variant: variant.trim() } : {}),
    inside: [...new Set(rest.map((x) => x.name).filter((n) => n !== first.name))],
  };
};

/** The fiber React keeps on a DOM element it rendered (`__reactFiber$<random>`), or `null` for one it did not. */
export const fiberOf = (el: Element): FiberLike | null => {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));

  return key ? ((el as unknown as Record<string, FiberLike | undefined>)[key] ?? null) : null;
};

/**
 * The design-system component an element of a screen belongs to. `undefined` when it cannot be told (React keeps no fiber
 * on the element), `null` when it can and the element is in no component of the system.
 */
export const dsComponentOfElement = (
  el: Element,
  levels: ReadonlyMap<string, string>,
): DsComponentMatch | null | undefined => {
  const fiber = fiberOf(el);

  if (!fiber) return undefined;

  return dsComponentOf(fiber, levels, el.closest('[data-pd-content]') ?? undefined);
};
