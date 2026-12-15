import { describe, expect, it } from 'vitest';

import {
  approach,
  at,
  easeOut,
  H,
  hiddenByPlanet,
  LAUNCH_FROM,
  OMEGA,
  ORBIT,
  slotAngle,
  smooth,
  W,
  WAITING_U,
} from '../src/satellites/orbit';

const angles = Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('the road of a launch', () => {
  it('starts outside the bottom-right corner of the picture', () => {
    for (const a of angles) {
      const p = approach(a, 0);
      expect(p.x).toBeGreaterThan(W);
      expect(p.y).toBeGreaterThan(H);
      expect(p).toMatchObject({ x: LAUNCH_FROM.x, y: LAUNCH_FROM.y });
    }
  });

  it('ends exactly on the place on the orbit', () => {
    for (const a of angles) {
      const end = approach(a, 1);
      const place = at(a);
      expect(near(end.x, place.x) && near(end.y, place.y)).toBe(true);
      expect(end.front).toBe(place.front);
    }
  });

  it('only gets closer to the place, never further, and stays near the corner side, never swinging far out of the picture', () => {
    for (const a of angles) {
      const place = at(a);
      let last = Number.POSITIVE_INFINITY;
      for (let i = 0; i <= 200; i++) {
        const p = approach(a, i / 200);
        const distance = Math.hypot(p.x - place.x, p.y - place.y);
        expect(distance).toBeLessThanOrEqual(last + 1e-9);
        expect(p.x).toBeLessThanOrEqual(LAUNCH_FROM.x + 30);
        expect(p.x).toBeGreaterThan(-W / 4);
        expect(p.y).toBeLessThanOrEqual(LAUNCH_FROM.y + 1e-9);
        expect(p.y).toBeGreaterThan(-H / 4);
        last = distance;
      }
    }
  });

  it('is a curve, not a straight line', () => {
    const a = slotAngle(0);
    const from = approach(a, 0);
    const to = approach(a, 1);
    const mid = approach(a, 0.5);
    // distance of the middle point from the straight line between the ends
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const off = Math.abs((to.x - from.x) * (from.y - mid.y) - (from.x - mid.x) * (to.y - from.y)) / length;
    expect(off).toBeGreaterThan(20);
  });

  it('is in front of everything until it has landed, and the waiting place is on it, inside the picture', () => {
    for (const a of angles) {
      expect(approach(a, 0.4).front).toBe(true);
      const wait = approach(a, WAITING_U);
      expect(wait.x).toBeGreaterThan(0);
      expect(wait.x).toBeLessThan(W + 40);
      expect(wait.y).toBeGreaterThan(0);
      expect(wait.y).toBeLessThan(H + 40);
    }
  });

  it('eases out: fast at the start, no speed on arrival', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.1)).toBeGreaterThan(0.2);
    expect(easeOut(1) - easeOut(0.99)).toBeLessThan(0.05);
  });
});

describe('the drift of the orbit', () => {
  it('turns once in 90 seconds', () => {
    expect(OMEGA * 90).toBeCloseTo(Math.PI * 2, 10);
  });

  it('keeps the order and the spacing of the satellites at any time', () => {
    const gap = (t: number) => [0, 1, 2].map((n) => slotAngle(n) + OMEGA * t).map((a, i, all) => a - (all[i - 1] ?? a));
    for (const t of [0, 13.7, 61, 400]) {
      gap(t).forEach((g, i) => expect(g).toBeCloseTo(gap(0)[i] as number, 9));
    }
  });

  it('puts a satellite behind the planet on the far half and the planet hides it there', () => {
    const top = at(Math.PI * 1.5);
    expect(top.front).toBe(false);
    expect(hiddenByPlanet(top, 36)).toBeGreaterThan(0.5);
    // on the near half, or far out at the side, nothing hides it
    expect(hiddenByPlanet(at(Math.PI / 2), 36)).toBe(0);
    expect(hiddenByPlanet(at(Math.PI * 1.02), 36)).toBe(0);
    expect(Math.hypot(top.x - ORBIT.cx, top.y - ORBIT.cy)).toBeLessThan(ORBIT.R);
  });

  it('smooth is 0 below, 1 above and steady between', () => {
    expect(smooth(0, 1, -1)).toBe(0);
    expect(smooth(0, 1, 2)).toBe(1);
    expect(smooth(0, 1, 0.5)).toBeCloseTo(0.5, 10);
  });
});
