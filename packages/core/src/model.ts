/**
 * The project model: everything the viewer and the tools know about a mockup project.
 * Pure data and types, no React and no DOM, so it can be used by the viewer, the CLI and tests alike.
 */

/** A device or browser size a screen is designed for. */
export type Viewport = {
  key: string;
  label: string;
  width: number;
  height: number;
  /** `device`: fixed-height frame, only the screen's scroll area scrolls (phones, tablets). `page`: the whole page scrolls (web). */
  kind: 'device' | 'page';
};

export const BUILT_IN_VIEWPORTS = {
  mobile: { key: 'mobile', label: 'Mobile', width: 390, height: 844, kind: 'device' },
  // the smallest and the largest phone people still use, to check a phone screen at both ends in the prototype
  'mobile-small': { key: 'mobile-small', label: 'iPhone SE', width: 375, height: 667, kind: 'device' },
  'mobile-large': { key: 'mobile-large', label: 'iPhone Pro Max', width: 430, height: 932, kind: 'device' },
  tablet: { key: 'tablet', label: 'Tablet', width: 820, height: 1180, kind: 'device' },
  // a web page on a tablet: tablet width, the whole page scrolls
  'tablet-web': { key: 'tablet-web', label: 'Tablet web', width: 820, height: 1180, kind: 'page' },
  laptop: { key: 'laptop', label: 'Laptop', width: 1280, height: 800, kind: 'page' },
  desktop: { key: 'desktop', label: 'Desktop', width: 1440, height: 900, kind: 'page' },
  // a web page on a phone: phone width, the whole page scrolls (landing pages, sites)
  'mobile-web': { key: 'mobile-web', label: 'Mobile web', width: 390, height: 844, kind: 'page' },
} as const satisfies Record<string, Viewport>;

/** What a screen file declares next to its component (`export const meta = defineScreen({...})`). */
export type ScreenMeta = {
  /** Permanent, human-friendly code shown on the board, e.g. `PL-01`. Never renumber; screens without a code are sandboxes. */
  code?: string;
  title: string;
  /** Viewport key; defaults to the project's `defaultViewport` (or the first of `viewports`). */
  viewport?: string;
  /**
   * A responsive page: one implementation at these sizes (e.g. `['desktop', 'tablet-web', 'mobile-web']`), the first
   * one on the board; the prototype shows one size at a time with a switch between them. Layout changes per size come from CSS container queries on the page (`@container`).
   */
  viewports?: string[];
  /** Logical parent screen id; `goBack()` opens it. */
  back?: string;
  /** Requirement ids this screen implements (traceability for Claude; the board does not show them). */
  requirements?: string[];
  /** Free-form note for the team, shown in the screen view. */
  note?: string;
};

/** A screen after loading: meta plus the identity derived from its file. */
export type Screen<C = unknown> = ScreenMeta & {
  /** URL key, derived from the file name (`plant-list.screen.tsx` -> `plant-list`). */
  id: string;
  /** Source file, relative to the project root. */
  file: string;
  component: C;
};

export type FlowPath = 'happy' | 'alternative' | 'negative';

/** What kind of state a screen is, for the flows diagram: an empty list, an error, or any other state of a step. */
export type StateKind = 'empty' | 'error' | 'other';

/** A screen that is a state of a step of the flow, not a step itself: the flows diagram hangs it under that step. */
export type FlowState = {
  /** Screen id of the state. It may also be listed in the flow's `screens` (so the board shows it); the diagram draws it as a state either way. */
  screen: string;
  /** Screen id of the step it belongs to. */
  of: string;
  /** Default `other`. An `other` state that links back to its step is drawn as a loop. */
  kind?: StateKind;
};

/**
 * Hints that adjust how the flows diagram lays a feature out. The engine computes a sensible layout from the structure
 * alone; a hint moves something when the result is not as clear as it could be. Every field is optional.
 */
export type FlowLayout = {
  /** Steps in a row of the main path before it wraps into the next row (default 6). */
  wrap?: number;
  /** States side by side under one step before they wrap into a second row (default 3). */
  statesPerRow?: number;
  /** Put a screen at a cell of the feature's grid: `col` counts card widths plus a gap from the left, `row` counts card heights plus a gap from the top of the main row. */
  place?: Record<string, { col?: number; row?: number }>;
};

/** A flow is an ordered path through screens; flows of a page that share a screen are one feature (one field on the board and in the flows diagram). Arrows are not declared, they are detected from the screens. */
export type Flow = {
  key: string;
  name: string;
  screens: string[];
  /**
   * Which kind of path this flow is, in the order UX maps them: the `happy` path first, then `alternative` paths
   * (detours, interruptions, other ways round), then `negative` ones (errors, dead ends, cancellations). Default `happy`.
   */
  path?: FlowPath;
  /** Stories this flow delivers (ids from `requirements/`, e.g. `REQ-03`), linked by the UX designer when drawing it. */
  requirements?: string[];
  /** Changes to this flow's screens waiting for approval: a changed screen is drawn in the place of the one it replaces. */
  versions?: FlowVersion[];
  /** Screens that are states of a step of this flow (the flows diagram hangs them under the step). */
  states?: FlowState[];
  /** Hints for the flows diagram layout. */
  layout?: FlowLayout;
};

/** One screen of a version: it either replaces a screen of the flow or is new. */
export type VersionScreen = {
  id: string;
  /** Screen id of the flow this one replaces. Omitted for a new screen. */
  replaces?: string;
  /** For new screens: insert after this screen of the flow (default: at the end). */
  after?: string;
  /** Finding numbers (from the version's report) this screen addresses. */
  findings?: number[];
  /** One line for the review screen: what changed on this screen. */
  note?: string;
  /**
   * The review stage this screen is the version for, when the team reviews in stages (`ux`, then `ui`): the UX
   * version and the UI version of the same screen are two screens of one change, side by side, never one overwritten.
   */
  stage?: ReviewStage;
  /** For the version of a later stage of a NEW screen: the id of the earlier stage's screen it continues. */
  follows?: string;
};

/** The stages of a review, in order. A screen goes UX → UI, then it is approved. */
export const REVIEW_STAGES = ['ux', 'ui'] as const;
export type ReviewStage = (typeof REVIEW_STAGES)[number];

export const isReviewStage = (v: unknown): v is ReviewStage =>
  typeof v === 'string' && (REVIEW_STAGES as readonly string[]).includes(v);

/** A version (branch) of a flow: e.g. the result of a UX review or an alternative concept for a client. */
export type FlowVersion = {
  key: string;
  name: string;
  /** ISO date `YYYY-MM-DD`. */
  date?: string;
  state: 'open' | 'merged' | 'dropped';
  /** Markdown report the findings come from, relative to the project root. */
  report?: string;
  screens: VersionScreen[];
};

/** A page groups the flows of one feature area (board page switcher). */
export type Page = { key: string; name: string; flows: Flow[] };

export type ProjectConfig = {
  title: string;
  /**
   * Language of the product: what the mockups are written in (`en`, `pl`, `de`…), and the `lang` of an exported page.
   * Orbito's own interface is in English whatever this says.
   */
  locale?: string;
  /** Viewport used by screens that do not set one. */
  defaultViewport?: string;
  /** Extra or overridden viewports. */
  viewports?: Record<string, Viewport>;
  /** A page of the project published as a static site with `orbito export` (e.g. a landing page). */
  site?: SiteConfig;
};

export type SiteConfig = {
  /** Id of the screen to export as `index.html`. */
  screen: string;
  /** `<title>` of the page (default: the screen title). */
  title?: string;
  /** `<meta name="description">`: one or two sentences shown by search engines and link previews. */
  description?: string;
  /** Language of the page content, e.g. `pl`, `en` (default: the project locale). */
  lang?: string;
  /** Output folder relative to the project (default `site`). */
  out?: string;
};

export type Project<C = unknown> = {
  config: Required<Pick<ProjectConfig, 'title' | 'locale' | 'defaultViewport'>> & ProjectConfig;
  viewports: Record<string, Viewport>;
  screens: Screen<C>[];
  pages: Page[];
};

/** The name people call a screen by: the last part of its title (`Plants / Plant list` → `Plant list`). */
export const screenName = (screen: Pick<ScreenMeta, 'title'>): string =>
  screen.title.split(' / ').pop() ?? screen.title;

/** Typed identity helpers for project files. */
export const defineConfig = (config: ProjectConfig): ProjectConfig => config;
export const defineScreen = (meta: ScreenMeta): ScreenMeta => meta;
export const definePage = (page: Page): Page => page;
