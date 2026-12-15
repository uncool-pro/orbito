// Navigation a page repeats (a row of category tabs on thirty screens) is not an arrow from every screen that shows it,
// and a label read from a big clickable card stays readable. Every page here is made up.
import { describe, expect, it } from 'vitest';

import { buildDiagram, checkFlows, linkLabel, pageNavigation, sharedTargets } from '../src';
import type { Hotspot, LinkMap } from '../src';
import { labelOf } from '../src/diagram-structure';
import { FOLIO_TABS, folioPage } from './synthetic';

const spot = (to: string, x: number, y: number, w = 64, h = 36, label = to): Hotspot => ({
  to,
  label,
  trigger: 'tap',
  x,
  y,
  w,
  h,
  belowFold: false,
});
/** A row of links side by side at the top of a screen, to every one of `ids` but the screen itself. */
const row = (self: string, ids: string[], y = 96) =>
  ids.map((id, i) => (id === self ? null : spot(id, 16 + i * 70, y))).filter((h): h is Hotspot => h !== null);
const button = (to: string, y = 720) => spot(to, 16, y, 343, 48);
const tabsOf = (screens: string[], links: LinkMap) =>
  Object.fromEntries([...pageNavigation(screens, links).tabs].map(([id, t]) => [id, [...t].sort()]));

describe('pageNavigation', () => {
  const cats = ['stocks', 'bonds', 'etfs', 'funds'];

  it('finds a row of tabs the page repeats, the active tab being no link', () => {
    const links: LinkMap = {
      stocks: row('stocks', cats),
      bonds: row('bonds', cats),
      card: [...row('card', cats), button('order')],
    };

    expect(tabsOf(Object.keys(links), links)).toEqual({
      stocks: ['bonds', 'etfs', 'funds'],
      bonds: ['etfs', 'funds', 'stocks'],
      card: ['bonds', 'etfs', 'funds', 'stocks'],
    });
  });

  it('finds a bar of three tabs, each screen linking to the two others', () => {
    const bar = ['list', 'week', 'profile'];
    const links: LinkMap = {
      list: row('list', bar, 758),
      week: row('week', bar, 758),
      'list-empty': row('list', bar, 758),
    };

    expect(Object.keys(tabsOf(Object.keys(links), links)).sort()).toEqual(['list', 'list-empty', 'week']);
  });

  it('is per page: a row two screens of the page show is not yet navigation', () => {
    const links: LinkMap = { stocks: row('stocks', cats), card: row('card', cats), other: row('other', cats) };

    expect(pageNavigation(['stocks', 'card'], links).tabs.size).toBe(0);
    expect(pageNavigation(['stocks', 'card', 'other'], links).tabs.size).toBe(3);
  });

  it('never takes a button for a tab: one on its own, a pair side by side, Cancel and Next through a wizard', () => {
    const links: LinkMap = {};

    for (const c of ['a', 'b', 'c', 'd', 'e']) links[`card-${c}`] = [button('order')];
    const pair = (a: string, b: string, y: number) => [spot(a, 16, y, 168, 48), spot(b, 191, y, 168, 48)];

    for (const c of ['a', 'b', 'c', 'd']) links[`position-${c}`] = pair('order', 'sell', 600);
    for (let i = 1; i <= 5; i++) links[`step${i}`] = pair('home', `step${i + 1}`, 720);

    expect(pageNavigation(Object.keys(links), links).tabs.size).toBe(0);
  });

  it('leaves a way that is also a button: "Back to the list" stays when the list is a tab', () => {
    const bar = ['list', 'week', 'profile'];
    const links: LinkMap = {
      list: row('list', bar, 758),
      week: row('week', bar, 758),
      done: [...row('done', bar, 758), button('list', 600)],
    };

    expect(tabsOf(Object.keys(links), links).done).toEqual(['profile', 'week']);
  });

  it('counts what most screens link to on the page, not in the whole project', () => {
    const links: LinkMap = { a: [button('home')], b: [button('home')], c: [button('home')], d: [button('x')] };

    for (let i = 0; i < 20; i++) links[`elsewhere-${i}`] = [button(`y${i}`)];
    expect(sharedTargets(links).has('home')).toBe(false);
    expect([...pageNavigation(['a', 'b', 'c', 'd'], links).shared]).toEqual(['home']);
  });
});

describe('a page with a row of category tabs on thirty screens (Folio, made up)', () => {
  const s = folioPage();
  const input = { ...s.input, shared: sharedTargets(s.links) };
  const page = buildDiagram(input, { level: 'page', show: { states: true, loops: true, errors: true, other: true } });
  const tabs = new Set<string>(FOLIO_TABS.map(([id]) => id));
  const into = (id: string) => (e: { to: string }) => e.to === id || e.to.endsWith(`:${id}`);

  it('is the page it says', () => {
    expect(s.count).toBeGreaterThan(95);
    expect(s.tabbed.length).toBe(30);
  });

  it('draws no arrow for a tab: only the ways a flow declares lead to the categories', () => {
    // Products: its main path to Stocks, and one alternative flow to each other category
    const toTabs = page.edges.filter((e) => [...tabs].some((t) => into(t)(e)));

    expect(toTabs.map((e) => e.id).sort()).toEqual([
      'products>bonds',
      'products>certs',
      'products>etfs',
      'products>funds',
      'products>stocks',
    ]);
    expect(page.edges.length).toBeLessThan(100);
  });

  it('keeps every way into the order: "Buy" on each product card, "Buy | Sell" on a position', () => {
    const cross = page.edges.filter((e) => e.kind === 'cross');

    expect(cross.map((e) => `${e.from}>${e.to} ${e.label}`).sort()).toEqual([
      'card-bond>order-form Buy',
      'card-cert>order-form Buy',
      'card-etf>order-form Buy',
      'card-fund>order-form Buy',
      'card-stock>order-form Buy',
      'position>order-form Buy',
      'position>order-limit Sell',
    ]);
  });

  it('is readable, and has nothing to say about links it does not draw', () => {
    const r = checkFlows(input);

    expect(r.issues).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('draws the same ways on one feature: an exit card to the order from each product card, none for a tab', () => {
    const card = buildDiagram(input, { level: 'feature', flowKey: 'card' });
    const exits = card.nodes.filter((n) => n.kind === 'exit');

    expect(exits.map((n) => n.label)).toEqual(Array(5).fill('Order'));
  });
});

describe('the label of a link', () => {
  it('is the aria-label when there is one', () => {
    expect(linkLabel('Open NovaTech', ['NovaTech S.A.', 'Subscription price'])).toBe('Open NovaTech');
  });

  it('keeps the words of a short trigger apart', () => {
    expect(linkLabel(null, ['Buy', 'now'])).toBe('Buy now');
    expect(linkLabel('  ', ['  Buy\n', ' '])).toBe('Buy');
  });

  it('names a big card by its first text, not by everything on it glued together', () => {
    expect(linkLabel(null, ['NovaTech S.A.', 'Subscription price', '1 250 PLN', 'Until 20.12'])).toBe('NovaTech S.A.');
    // a badge before the name is not what the card is called
    expect(linkLabel(null, ['New', '-20%', 'Orion Fund', 'Subscription price', '1 250 PLN'])).toBe('Orion Fund');
  });

  it('is cut on an arrow after a whole word', () => {
    const links: LinkMap = { a: [spot('b', 0, 0, 10, 10, 'Monstera, Living room, Water today')] };

    expect(labelOf(links, 'a', 'b')).toEqual({
      text: 'Monstera, Living room…',
      full: 'Monstera, Living room, Water today',
    });
  });

  it('is cut inside a word that takes most of the room', () => {
    const links: LinkMap = { a: [spot('b', 0, 0, 10, 10, 'Go Supercalifragilisticexpialidocious')] };

    expect(labelOf(links, 'a', 'b')?.text).toBe('Go Supercalifragilisticex…');
  });
});
