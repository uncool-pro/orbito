/**
 * The geometry of the orbit picture on the Satellites screen (direction E, chosen by Jakub with a UI designer on
 * 3.12.2026): a horizontal orbit seen slightly from above and tilted, drawn as fine dust; the product as a planet in
 * the middle; each satellite an orb in its own hue. Pure numbers, no DOM: the component draws, this file places.
 *
 * Everything is in the picture's own units (W × H); the component scales the whole picture to the room it has.
 */

export const W = 610;
export const H = 440;

/** Centre, planet radius, orbit radii and tilt (degrees, negative = the right side higher). */
export const ORBIT = { cx: 305, cy: 222, R: 104, rx: 262, ry: 70, tilt: -10 } as const;

/** Orb sizes: a satellite, a group (it carries moons), the planet. */
export const SAT_D = 36;
export const GROUP_D = 40;

const tc = Math.cos((ORBIT.tilt * Math.PI) / 180);
const ts = Math.sin((ORBIT.tilt * Math.PI) / 180);

export type Point = {
  x: number;
  y: number /** In front of the planet (the near half of the orbit). */;
  front: boolean;
};

/** A point on the orbit at angle `a`; `k` > 1 is further out, for a satellite still on its way. */
export const at = (a: number, k = 1): Point => {
  const x = Math.cos(a) * ORBIT.rx * k;
  const y = Math.sin(a) * ORBIT.ry * k;

  return { x: ORBIT.cx + x * tc - y * ts, y: ORBIT.cy + x * ts + y * tc, front: Math.sin(a) > 0 };
};

/** The unit tangent of the orbit at angle `a`, to spread the dust across the line. */
const tangent = (a: number) => {
  const x = -Math.sin(a) * ORBIT.rx;
  const y = Math.cos(a) * ORBIT.ry;
  const X = x * tc - y * ts;
  const Y = x * ts + y * tc;
  const l = Math.hypot(X, Y);

  return { x: X / l, y: Y / l };
};

/**
 * Where the nth satellite sits: the first places are picked so that nobody hides behind the planet and the name tags
 * have room (two in front, two behind, then the sides); past six they spread evenly. A satellite keeps its place when
 * another one is switched, because the list keeps its order.
 */
const SLOTS = [2.05, 0.75, 3.62, 5.78, 2.88, 0.12];
export const slotAngle = (n: number) => SLOTS[n] ?? 1.4 + n * 2.39996;

/** How fast the orbit turns: one round in 90 seconds, as on the website. Every satellite turns at this one speed. */
export const OMEGA = (2 * Math.PI) / 90;

/** Where a launch starts: just outside the bottom-right corner of the picture. */
export const LAUNCH_FROM = { x: W + 36, y: H + 36 } as const;

/** The two control points of the road, as (along, sideways) shares of the way from the corner to the place. */
const BEND = { a: [0.3, 0.2], b: [0.72, 0.12] } as const;

/**
 * The road a satellite is sent along: a smooth curve from the bottom-right corner of the picture to its place on the
 * orbit at angle `a` (where that place is when it lands). `u` runs from 0 (outside the corner) to 1 (on the orbit,
 * exactly); the curve climbs first, then sweeps in towards the place, and never gets further from it. The road is in
 * front of everything: the point says `front: true` until the satellite has landed.
 */
export const approach = (a: number, u: number): Point => {
  const to = at(a);
  if (u >= 1) return to;
  const k = Math.max(0, u);
  const c = LAUNCH_FROM;
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  // the bend: sideways to the direction of travel
  const nx = -dy;
  const ny = dx;
  const p1 = { x: c.x + dx * BEND.a[0] + nx * BEND.a[1], y: c.y + dy * BEND.a[0] + ny * BEND.a[1] };
  const p2 = { x: c.x + dx * BEND.b[0] + nx * BEND.b[1], y: c.y + dy * BEND.b[0] + ny * BEND.b[1] };
  const m = 1 - k;

  return {
    x: m * m * m * c.x + 3 * m * m * k * p1.x + 3 * m * k * k * p2.x + k * k * k * to.x,
    y: m * m * m * c.y + 3 * m * m * k * p1.y + 3 * m * k * k * p2.y + k * k * k * to.y,
    front: true,
  };
};

/** Where a satellite on its way waits: part of the way along that same road, so the launch finishes the road it is on. */
export const WAITING_U = 0.55;

/** A small seeded random, so the dust is the same on every load (and in screenshots). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export type Grain = { x: number; y: number; r: number; alpha: number; front: boolean };

let dust: Grain[] | null = null;

/**
 * The orbit as dust: grains spread evenly along the line (by its length, so the ends do not clump), most close to it
 * and a quarter in a wider, fainter haze. The half behind the planet is fainter and stops at the planet's edge.
 * Computed once; it never moves in the app.
 */
export const orbitDust = (count = 15000, sigma = 2.1): Grain[] => {
  if (dust?.length) return dust;
  const M = 2000;
  const lengths = [0];
  let prev = at(0);
  for (let j = 1; j <= M; j++) {
    const p = at((j / M) * Math.PI * 2);
    lengths.push(lengths[j - 1]! + Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }
  const total = lengths[M]!;
  const r = seeded(7);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
  const out: Grain[] = [];
  for (let i = 0; i < count; i++) {
    const target = r() * total;
    let lo = 0;
    let hi = M;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid]! < target) lo = mid;
      else hi = mid;
    }
    const a = (lo / M) * Math.PI * 2;
    const base = at(a);
    const t = tangent(a);
    const haze = r() < 0.28;
    const off = gauss() * (haze ? sigma * 3.2 : sigma);
    const x = base.x - t.y * off;
    const y = base.y + t.x * off;
    const size = haze ? 0.3 + r() * 0.4 : 0.32 + r() * 0.55 + (r() < 0.015 ? 0.6 : 0);
    const alpha = (haze ? 0.3 : 1) * (0.3 + 0.7 * r()) * (base.front ? 0.62 : 0.3);
    if (!base.front && Math.hypot(x - ORBIT.cx, y - ORBIT.cy) < ORBIT.R + 1) continue;
    out.push({ x, y, r: size, alpha, front: base.front });
  }
  dust = out;

  return out;
};

/** Moons of a group: small spheres (two or three) on a tight tilted ring around it, the near half in front of the orb. */
export const moonPlaces = (d: number, count: number) => {
  const rx = d;
  const ry = d * 0.3;
  const c = Math.cos((-14 * Math.PI) / 180);
  const s = Math.sin((-14 * Math.PI) / 180);
  const sizes = [3.4, 2.8, 2.4];

  return Array.from({ length: count }, (_, i) => {
    const a = 0.55 + (i * 2 * Math.PI) / (count === 2 ? 2 : Math.max(count, 3));
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;

    return { x: x * c - y * s, y: x * s + y * c, r: ((sizes[i] ?? 2.4) * d) / 38, front: Math.sin(a) > 0 };
  });
};

/** The tight ring the moons sit on, as two halves of an SVG path around (0, 0). */
export const moonRing = (d: number, front: boolean) => {
  const c = Math.cos((-14 * Math.PI) / 180);
  const s = Math.sin((-14 * Math.PI) / 180);
  const [from, to] = front ? [0, Math.PI] : [Math.PI, 2 * Math.PI];
  let path = '';
  for (let i = 0; i <= 40; i++) {
    const a = from + ((to - from) * i) / 40;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.3;
    path += `${i ? 'L' : 'M'}${(x * c - y * s).toFixed(1)} ${(x * s + y * c).toFixed(1)}`;
  }

  return path;
};

/** The launch, in seconds: the flight, then the trail fades while the halo rises and fades, and one ring pulses. */
export const LAUNCH = { flight: 1.6, trailFade: 1.2, haloRise: 0.25, haloFade: 2, pulse: 1.1 } as const;

export const easeOut = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2.4;

export const easeInOut = (x: number) => {
  const t = Math.min(1, Math.max(0, x));

  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** A smooth step from 0 at `a` to 1 at `b`. */
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));

  return t * t * (3 - 2 * t);
};

/** How much of an orb of diameter `d` at `p`, on the far half of the orbit, the planet covers: 0 to 1. */
export const hiddenByPlanet = (p: Point, d: number) => {
  if (p.front) return 0;
  const r = d / 2;

  return clamp01((ORBIT.R + r - Math.hypot(p.x - ORBIT.cx, p.y - ORBIT.cy)) / (2 * r));
};
