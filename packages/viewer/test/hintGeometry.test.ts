import { describe, expect, it } from 'vitest';

import {
  CLICKABLE,
  hintBoxes,
  hintsOn,
  intersect,
  leadsSomewhere,
  scaleRadius,
  visiblePart,
} from '../src/app/hintGeometry';
import type { Found } from '../src/app/hintGeometry';

// the tests run without a DOM: an element is just enough of one for `closest`
const el = (matches: string[]): Element =>
  ({ closest: (selector: string) => (matches.some((m) => selector.includes(m)) ? {} : null) }) as unknown as Element;

describe('which clicks lead somewhere', () => {
  it('lights the links of a screen and its back links, by what the runtime puts on them', () => {
    expect(CLICKABLE).toBe('[data-pd-to], [data-pd-back]');
  });

  it('a click on a link, or inside one, shows nothing; a link to a section or a site is not a miss either', () => {
    expect(leadsSomewhere(el(['data-pd-to']))).toBe(true);
    expect(leadsSomewhere(el(['data-pd-back']))).toBe(true);
    expect(leadsSomewhere(el(['data-pd-href']))).toBe(true);
    expect(leadsSomewhere(el([]))).toBe(false);
  });

  it('a click into a field or a choice is used in place, not a miss', () => {
    for (const tag of ['input', 'select', 'textarea', 'label', '[contenteditable]'])
      expect(leadsSomewhere(el([tag]))).toBe(true);
  });
});

describe('the switch', () => {
  it('is on unless the person turned it off', () => {
    expect(hintsOn({})).toBe(true);
    expect(hintsOn({ prototypeHints: true })).toBe(true);
    expect(hintsOn({ prototypeHints: false })).toBe(false);
  });
});

describe('the rectangles', () => {
  const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

  it('intersect keeps the common part, and nothing for boxes that only touch', () => {
    expect(intersect(box(0, 0, 10, 10), box(5, 5, 10, 10))).toEqual(box(5, 5, 5, 5));
    expect(intersect(box(0, 0, 10, 10), box(10, 0, 10, 10))).toBeNull();
  });

  it('are cut by every box that clips them, and dropped when scrolled out of sight', () => {
    expect(visiblePart(box(0, 0, 100, 100), [])).toEqual(box(0, 0, 100, 100));
    expect(visiblePart(box(0, 80, 100, 40), [box(0, 0, 100, 100)])).toEqual(box(0, 80, 100, 20));
    expect(visiblePart(box(0, 120, 100, 40), [box(0, 0, 100, 100)])).toBeNull();
  });

  it('scale the corners with the zoom and leave percentages as they are', () => {
    expect(scaleRadius('12px', 0.5)).toBe('6px');
    expect(scaleRadius('0px', 2)).toBe('0px');
    expect(scaleRadius('10px 20px', 1.5)).toBe('15px 30px');
    expect(scaleRadius('50%', 0.4)).toBe('50%');
  });

  const found = (rect: Found['rect'], clips: Found['clips'] = []): Found => ({
    rect,
    clips,
    radii: ['8px', '8px', '0px', '0px'],
  });

  it('are given relative to the layer, with the corners of each element, at the zoom of the screen', () => {
    expect(hintBoxes([found(box(120, 230, 80, 40))], { x: 100, y: 200 }, 0.5)).toEqual([
      { x: 20, y: 30, w: 80, h: 40, radius: '4px 4px 0px 0px' },
    ]);
  });

  it('leave out an element with no size and one scrolled away, and cut one that is half in sight', () => {
    const area = box(0, 0, 200, 100);
    const got = hintBoxes(
      [
        found(box(10, 10, 0, 40)),
        found(box(10, 150, 50, 20), [area]),
        found(box(10, 80, 50, 40), [area]),
        found(box(10, 10, 50, 20), [area]),
      ],
      { x: 0, y: 0 },
      1,
    );

    expect(got.map((g) => [g.y, g.h])).toEqual([
      [80, 20],
      [10, 20],
    ]);
  });
});
