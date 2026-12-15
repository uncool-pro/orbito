// Made-up pages of any size, for the tests that time the layout. Nothing here is copied from a real project.
import type { DiagramInput, Flow, Hotspot, LinkMap } from '../src';

export type Synthetic = {
  flows: Flow[];
  links: LinkMap;
  input: DiagramInput;
  count: number;
  /** For a board: the screens drawn as web pages (the rest are phones). */
  web: (id: string) => boolean;
  /** For a board: the cards that carry a version switch and an "In review" tag (a change waits on them). */
  ui: (id: string) => { above: boolean; below: boolean };
};

const finish = (flows: Flow[], links: LinkMap, more: Partial<Pick<Synthetic, 'web' | 'ui'>> = {}): Synthetic => {
  const all = new Set(flows.flatMap((f) => [...f.screens, ...(f.states ?? []).flatMap((s) => [s.screen, s.of])]));

  return {
    flows,
    links,
    input: { flows, links, exists: (id) => all.has(id), nameOf: (id) => id },
    count: all.size,
    web: () => false,
    ui: () => ({ above: false, below: false }),
    ...more,
  };
};

const linker =
  (links: LinkMap) =>
  (from: string, to: string, label: string, y = 0) => {
    const spot: Hotspot = { to, label, trigger: 'tap', x: 10, y, w: 80, h: 20, belowFold: false };

    links[from] = [...(links[from] ?? []), spot];
  };

/**
 * A page of about `n` screens made of features side by side: copies of a booking feature (a main path, states,
 * alternatives, errors, loops, labelled links), each copy leading into the one before it. What a real board has too:
 * a "Manage" feature that starts at the booking's confirmation and ends at a help screen every copy shares (each drawn
 * live once, a small card elsewhere), a web page in
 * each copy among the phones (the detail), a layout hint, and a change waiting on the seats of every copy.
 */
export const featuresPage = (n: number): Synthetic => {
  const flows: Flow[] = [];
  const links: LinkMap = {};
  const link = linker(links);

  for (let c = 0; c < Math.max(1, Math.round(n / 20)); c++) {
    const s = (id: string) => `${id}-${c}`;
    const main = ['search', 'results', 'detail', 'seats', 'extras', 'passengers', 'pay', 'confirmation'].map(s);

    flows.push(
      {
        key: `H${c}`,
        name: `Book ${c}`,
        path: 'happy',
        screens: main,
        states: [
          { screen: s('results-empty'), of: s('results'), kind: 'empty' },
          { screen: s('seats-full'), of: s('seats'), kind: 'error' },
          { screen: s('pay-pending'), of: s('pay') },
        ],
      },
      {
        key: `A1-${c}`,
        name: 'Saved profile',
        path: 'alternative',
        screens: [s('search'), s('saved'), s('detail'), s('passengers-saved'), s('pay'), s('confirmation')],
      },
      { key: `A2-${c}`, name: 'From a deal', path: 'alternative', screens: [s('deals'), s('detail'), s('seats')] },
      {
        key: `A3-${c}`,
        name: 'Change dates',
        path: 'alternative',
        screens: [s('results'), s('calendar'), s('results')],
      },
      { key: `A4-${c}`, name: 'Baggage', path: 'alternative', screens: [s('extras'), s('baggage'), s('extras')] },
      { key: `N1-${c}`, name: 'Declined', path: 'negative', screens: [s('pay'), s('declined'), s('pay')] },
      { key: `N2-${c}`, name: 'Offline', path: 'negative', screens: [s('results'), s('offline')] },
      { key: `N3-${c}`, name: 'Expired', path: 'negative', screens: [s('passengers'), s('expired'), s('search')] },
      {
        key: `O${c}`,
        name: `Manage ${c}`,
        screens: [s('confirmation'), s('bookings'), s('booking'), s('cancel'), s('cancelled'), 'help'],
        layout: { place: { [s('cancelled')]: { row: 1 } } },
      },
    );
    main.forEach((id, i) => main[i + 1] && link(id, main[i + 1]!, `Next ${i}`, 10));
    link(s('search'), s('saved'), 'Use a saved profile', 40);
    link(s('results'), s('calendar'), 'Change the dates', 40);
    link(s('results'), s('search'), 'New search', 80);
    link(s('extras'), s('baggage'), 'Add baggage', 40);
    link(s('pay'), s('declined'), 'Card declined', 40);
    link(s('confirmation'), s('bookings'), 'My bookings', 60);
    link(s('bookings'), s('booking'), 'Open a booking');
    link(s('booking'), s('cancel'), 'Cancel the booking');
    link(s('cancel'), s('cancelled'), 'Yes, cancel');
    link(s('cancelled'), 'help', 'Get help');
    if (c > 0) link(s('detail'), `detail-${c - 1}`, 'Compare', 120);
  }

  return finish(flows, links, {
    web: (id) => id.startsWith('detail-'),
    ui: (id) => {
      const changed = id.startsWith('seats-');

      return { above: changed, below: changed };
    },
  });
};

/**
 * One feature of about `n` screens: a long main path, a state under every other step, a branch out of every third step
 * that rejoins two steps later, an error branch out of every fifth, and ways back to earlier rows.
 */
export const oneFeature = (n: number): Synthetic => {
  const steps = Math.max(4, Math.round(n / 2.2));
  const main = Array.from({ length: steps }, (_, i) => `m${i}`);
  const states: NonNullable<Flow['states']> = [];
  const flows: Flow[] = [{ key: 'M', name: 'Main', path: 'happy', screens: main, states }];
  const links: LinkMap = {};
  const link = linker(links);
  let count = steps;

  main.forEach((id, i) => {
    if (main[i + 1]) link(id, main[i + 1]!, `Continue ${i}`, 20);
    if (count >= n) return;
    if (i % 2 === 0) {
      states.push({ screen: `${id}-st`, of: id, kind: i % 4 ? 'other' : 'empty' });
      link(id, `${id}-st`, 'Show state', 60);
      count++;
    }
    if (i % 3 === 0 && main[i + 2] && count < n) {
      flows.push({ key: `B${i}`, name: `Alt ${i}`, path: 'alternative', screens: [id, `${id}-alt`, main[i + 2]!] });
      link(id, `${id}-alt`, 'Other way', 90);
      link(`${id}-alt`, main[i + 2]!, 'Back on track', 20);
      count++;
    }
    if (i % 5 === 0 && count < n) {
      flows.push({ key: `E${i}`, name: `Err ${i}`, path: 'negative', screens: [id, `${id}-err`, id] });
      link(id, `${id}-err`, 'Fails', 120);
      link(`${id}-err`, id, 'Retry', 20);
      count++;
    }
    if (i % 7 === 6) link(id, main[i - 4]!, 'Start over', 140);
  });

  return finish(flows, links);
};

/** The five tabs of the categories in the made-up brokerage of `folioPage`: each opens the list of that category. */
export const FOLIO_TABS = [
  ['stocks', 'Stocks'],
  ['bonds', 'Bonds'],
  ['etfs', 'ETFs'],
  ['funds', 'Funds'],
  ['certs', 'Certificates'],
] as const;

/**
 * One page of a made-up brokerage app, "Folio": eleven features and about a hundred phone screens. A row of five
 * category tabs (Stocks, Bonds, ETFs, Funds, Certificates) sits at the top of about thirty screens in four features
 * (Wallet, Products, Product card, Watchlist), each tab opening the list of its category; the list of a category shows
 * the row with its own tab active (not a link). The rest are the usual buttons of a flow: one "Next" at the bottom of
 * each step, "Buy" on every product card (a way into the Order feature no flow declares), "Buy | Sell" side by side on
 * a position.
 */
export const folioPage = (): Synthetic & { tabbed: string[] } => {
  const flows: Flow[] = [];
  const links: LinkMap = {};
  const tabbed: string[] = [];
  const spot = (from: string, to: string, label: string, box: { x: number; y: number; w: number; h: number }) => {
    links[from] = [...(links[from] ?? []), { to, label, trigger: 'tap', ...box, belowFold: false }];
  };
  const tabs = (id: string) => {
    tabbed.push(id);
    FOLIO_TABS.forEach(([to, label], i) => {
      if (to !== id) spot(id, to, label, { x: 16 + i * 70, y: 96, w: 64, h: 36 });
    });
  };
  const next = (from: string, to: string, label = 'Next') => spot(from, to, label, { x: 16, y: 720, w: 343, h: 48 });
  const feature = (key: string, name: string, steps: string[], withTabs = false) => {
    flows.push({
      key,
      name,
      path: 'happy',
      screens: steps,
      states: steps.filter((_, i) => i % 2 === 1).map((id) => ({ screen: `${id}-empty`, of: id, kind: 'empty' })),
    });
    steps.forEach((id, i) => {
      if (steps[i + 1]) next(id, steps[i + 1]!);
      if (withTabs) tabs(id);
    });
  };
  const alt = (key: string, name: string, screens: string[], withTabs = false, path: Flow['path'] = 'alternative') => {
    flows.push({ key, name, path, screens });
    screens.forEach((id, i) => {
      if (screens[i + 1] && !links[id]?.some((h) => h.to === screens[i + 1])) next(id, screens[i + 1]!);
    });
    if (withTabs) for (const id of screens) if (!tabbed.includes(id)) tabs(id);
  };

  feature('wallet', 'Wallet', ['wallet', 'positions', 'position', 'position-history', 'position-docs', 'summary']);
  for (const id of ['wallet', 'positions', 'position']) tabs(id);
  feature('products', 'Products', ['products', 'stocks', 'stocks-filter', 'stocks-results', 'compare', 'saved'], true);
  for (const [cat] of FOLIO_TABS.slice(1)) alt(`products-${cat}`, cat, ['products', cat, `${cat}-results`], true);
  const card = ['card-stock', 'card-chart', 'card-news', 'card-docs', 'card-costs', 'card-risk'];

  feature('card', 'Product card', card, true);
  for (const kind of ['bond', 'etf', 'fund', 'cert'])
    alt(`card-${kind}`, `A ${kind}`, [`card-${kind}`, 'card-chart'], true);
  feature('order', 'Order', ['order-form', 'order-limit', 'order-review', 'order-sign', 'order-done']);
  alt('order-error', 'Rejected', ['order-review', 'order-rejected', 'order-review'], false, 'negative');
  feature('ipo', 'IPO', ['ipos', 'ipo', 'ipo-prospectus', 'ipo-subscribe', 'ipo-review', 'ipo-done']);
  alt('ipo-closed', 'Closed', ['ipo-subscribe', 'ipo-closed'], false, 'negative');
  feature('watch', 'Watchlist', ['watchlist', 'watch-edit', 'watch-add', 'watch-search', 'watch-saved']);
  for (const id of ['watchlist', 'watch-add', 'watch-search']) tabs(id);
  feature('alerts', 'Alerts', ['alerts', 'alert-new', 'alert-price', 'alert-review', 'alert-saved']);
  feature('transfer', 'Transfers', ['transfer', 'transfer-from', 'transfer-amount', 'transfer-sign', 'transfer-done']);
  feature('reports', 'Reports', ['reports', 'report-year', 'report-tax', 'report-download', 'report-sent']);
  feature('settings', 'Settings', ['settings', 'profile', 'security', 'devices', 'device', 'settings-saved']);
  feature('news', 'News', ['news', 'article', 'related', 'author', 'author-follow']);

  // the ways no flow declares: "Buy" alone on every product card, "Buy | Sell" side by side on a position
  for (const id of ['card-stock', 'card-bond', 'card-etf', 'card-fund', 'card-cert'])
    spot(id, 'order-form', 'Buy', { x: 16, y: 660, w: 343, h: 48 });
  spot('position', 'order-form', 'Buy', { x: 16, y: 600, w: 168, h: 48 });
  spot('position', 'order-limit', 'Sell', { x: 191, y: 600, w: 168, h: 48 });

  return { ...finish(flows, links), tabbed };
};
