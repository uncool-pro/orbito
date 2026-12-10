/**
 * ALPHA ONLY (see ALPHA-ONLY.md): the arithmetic of the measuring page `#/perf`. Pure functions, no DOM, unit-tested in
 * `test/perf.test.ts`. Every number here is about timing and load, never about what a project shows.
 */

/** The value at quantile `q` (0..1) of numbers sorted ascending, by nearest rank; 0 for none. */
export const quantile = (sorted: readonly number[], q: number): number => {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil(q * sorted.length) - 1;

  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))]!;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export type Spread = { n: number; min: number; median: number; p90: number; max: number };

/** Min, median, p90 and max of a list of counts. */
export const spread = (values: readonly number[]): Spread => {
  const s = [...values].sort((a, b) => a - b);

  return { n: s.length, min: s[0] ?? 0, median: quantile(s, 0.5), p90: quantile(s, 0.9), max: s.at(-1) ?? 0 };
};

export type FrameStats = {
  /** Frames the page drew in the phase. */
  frames: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  /** Gaps between two frames longer than two frames at 60 Hz, and than three: a stutter you notice. */
  over33: number;
  over50: number;
  /** Frames per second over the whole phase. */
  fps: number;
};

/** What the gaps between `requestAnimationFrame` timestamps say about a phase. */
export const frameStats = (stamps: readonly number[]): FrameStats => {
  const gaps = stamps.slice(1).map((t, i) => t - stamps[i]!);
  const s = [...gaps].sort((a, b) => a - b);
  const span = stamps.length > 1 ? stamps.at(-1)! - stamps[0]! : 0;

  return {
    frames: stamps.length,
    medianMs: round1(quantile(s, 0.5)),
    p95Ms: round1(quantile(s, 0.95)),
    maxMs: round1(s.at(-1) ?? 0),
    over33: gaps.filter((g) => g > 33).length,
    over50: gaps.filter((g) => g > 50).length,
    fps: span > 0 ? round1((gaps.length * 1000) / span) : 0,
  };
};

export type LongFrame = { start: number; duration: number; blocking: number };
export type LongStats = { count: number; blockingMs: number; worstMs: number };

/** The long frames (or long tasks) that started inside a phase: how many, their blocking time, the worst one. */
export const longStats = (entries: readonly LongFrame[], from: number, to: number): LongStats => {
  const inside = entries.filter((e) => e.start >= from && e.start <= to);

  return {
    count: inside.length,
    blockingMs: Math.round(inside.reduce((sum, e) => sum + e.blocking, 0)),
    worstMs: Math.round(inside.reduce((worst, e) => Math.max(worst, e.duration), 0)),
  };
};

export type SizeBucket = { w: number; h: number; kind: 'mobile' | 'web'; count: number };

/** Below this width a frame is a phone's (or a small tablet's). */
const MOBILE_BELOW = 768;

/** How many cards have each frame size, the most common first (ties: the smaller first). */
export const sizeHistogram = (sizes: readonly { w: number; h: number }[]): SizeBucket[] => {
  const by = new Map<string, SizeBucket>();

  for (const { w, h } of sizes) {
    const key = `${w}x${h}`;
    const b = by.get(key) ?? { w, h, kind: w < MOBILE_BELOW ? 'mobile' : 'web', count: 0 };

    b.count += 1;
    by.set(key, b);
  }

  return [...by.values()].sort((a, b) => b.count - a.count || a.w - b.w || a.h - b.h);
};

/**
 * The browser and system in a few words, from the user agent: name, major version and the system, nothing else
 * (no build numbers, no device model).
 */
export const shortAgent = (ua: string): { browser: string; os: string } => {
  const m = (re: RegExp) => re.exec(ua)?.[1];
  const browser =
    (m(/Edg\/(\d+)/) && `Edge ${m(/Edg\/(\d+)/)}`) ||
    (m(/Firefox\/(\d+)/) && `Firefox ${m(/Firefox\/(\d+)/)}`) ||
    (m(/(?:Chrome|CriOS)\/(\d+)/) && `Chrome ${m(/(?:Chrome|CriOS)\/(\d+)/)}`) ||
    (/Safari\//.test(ua) && m(/Version\/(\d+)/) && `Safari ${m(/Version\/(\d+)/)}`) ||
    'other';
  const os = /iPhone|iPad|iPod/.test(ua)
    ? 'iOS'
    : /Mac OS X|Macintosh/.test(ua)
      ? 'macOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Android/.test(ua)
          ? 'Android'
          : /Linux|X11/.test(ua)
            ? 'Linux'
            : 'other';

  return { browser, os };
};
