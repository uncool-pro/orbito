import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { useT } from '../i18n';
import type { OrbitSatellite } from './model';
import {
  approach,
  at,
  easeInOut,
  GROUP_D,
  H,
  LAUNCH,
  moonPlaces,
  moonRing,
  ORBIT,
  orbitDust,
  type Point,
  SAT_D,
  slotAngle,
  W,
  WAITING_U,
} from './orbit';

export type { OrbitSatellite } from './model';

export type OrbitGraphicProps = {
  /** The satellites that are on, in a stable order: each keeps its place on the orbit when another is switched. */
  satellites: readonly OrbitSatellite[];
  /** The one being looked at; it glows and the others recede. */
  highlight?: string;
};

/** A satellite that has just come onto the orbit: when it set off (ms, page clock) and from where on its road. */
type Flight = { start: number; from: number };

const total = (f: Flight) =>
  LAUNCH.flight * (1 - f.from) + Math.max(LAUNCH.haloRise + LAUNCH.haloFade, LAUNCH.trailFade);

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const PICTURE_KEY = 'orbito:orbit-picture';

/** What the orbit showed last in this tab (id → on its way), or null the first time. */
const lastPicture = (): Map<string, boolean> | null => {
  try {
    const saved = sessionStorage.getItem(PICTURE_KEY);

    return saved ? new Map(JSON.parse(saved) as [string, boolean][]) : null;
  } catch {
    return null;
  }
};

const keepPicture = (picture: Map<string, boolean>) => {
  try {
    sessionStorage.setItem(PICTURE_KEY, JSON.stringify([...picture]));
  } catch {
    // no storage: the next reload simply shows the orbit without the flight
  }
};

/** The dust, drawn once per size: the half behind the planet on one canvas, the near half on the other. */
const drawDust = (canvas: HTMLCanvasElement | null, front: boolean, scale: number) => {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const ratio = scale * (window.devicePixelRatio || 1);
  canvas.width = Math.round(W * ratio);
  canvas.height = Math.round(H * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = getComputedStyle(canvas).getPropertyValue('--pd-space-dust').trim() || 'white';
  for (const g of orbitDust()) {
    if (g.front !== front) continue;
    ctx.globalAlpha = g.alpha;
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.r, 0, 7);
    ctx.fill();
  }
};

/** The moons of a group: the ring and the spheres of one half (the far half under the orb, the near half over it). */
const Moons = ({ d, count, front }: { d: number; count: number; front: boolean }) => (
  <svg className={`pd-orbit__moons${front ? ' is-front' : ''}`} aria-hidden="true">
    <path className="pd-orbit__moon-ring" d={moonRing(d, front)} />
    {moonPlaces(d, count).map(
      (m, i) =>
        m.front === front && (
          // biome-ignore lint/suspicious/noArrayIndexKey: the moons are anonymous and never reorder
          <circle key={i} className={`pd-orbit__moon is-m${i}`} cx={m.x} cy={m.y} r={m.r} />
        ),
    )}
  </svg>
);

/**
 * The picture of the orbit (direction E, Jakub and a UI designer, 3.12.2026): your product as a marbled planet in the
 * middle, Orbito as an orbit of fine dust, each satellite an orb in its own hue (`hueOf`), a group with its moons. It
 * stands still; the only motion is a launch: a satellite that comes on flies in on a thin line and lands with a soft
 * halo and one pulse. With reduced motion it simply appears. Layers, back to front: far dust, satellites behind, the
 * planet, near dust, the launch lines and satellites in front, the name tags.
 */
export const OrbitGraphic = ({ satellites, highlight }: OrbitGraphicProps) => {
  const t = useT();
  const marble = `pd-marble-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const near = useRef<HTMLCanvasElement>(null);
  const [fit, setFit] = useState({ scale: 1, left: 0, top: 0 });

  // the picture keeps its proportions and takes the room it has
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let drawn = 0;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const scale = Math.min(width / W, height / H);
      setFit({ scale, left: (width - W * scale) / 2, top: (height - H * scale) / 2 });
      if (Math.abs(scale - drawn) > 0.01) {
        drawn = scale;
        drawDust(back.current, false, scale);
        drawDust(near.current, true, scale);
      }
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);

    return () => watch.disconnect();
  }, []);

  // a launch: whatever has come fully onto the orbit since the last picture flies in. A switch reloads the page (the
  // project's satellite files changed), so the last picture is kept for this tab; the very first one never flies
  const landed = useRef<Map<string, boolean> | null>(null);
  const [flights, setFlights] = useState<Record<string, Flight>>({});
  useLayoutEffect(() => {
    const now = new Map(satellites.filter((s) => !s.off).map((s) => [s.id, Boolean(s.way)]));
    const before = landed.current ?? lastPicture();
    landed.current = now;
    keepPicture(now);
    if (!before || reducedMotion()) return;
    const start = performance.now();
    const fresh: Record<string, Flight> = {};
    for (const [id, way] of now)
      if (!way && before.get(id) !== false) fresh[id] = { start, from: before.has(id) ? WAITING_U : 0 };
    if (Object.keys(fresh).length) setFlights((f) => ({ ...f, ...fresh }));
  }, [satellites]);

  const [clock, setClock] = useState(0);
  const flying = Object.keys(flights).length > 0;
  useEffect(() => {
    if (!flying) return;
    let frame = requestAnimationFrame(function tick(time) {
      setClock(time);
      setFlights((all) => {
        const left = Object.fromEntries(Object.entries(all).filter(([, f]) => (time - f.start) / 1000 < total(f)));

        return Object.keys(left).length === Object.keys(all).length ? all : left;
      });
      frame = requestAnimationFrame(tick);
    });

    return () => cancelAnimationFrame(frame);
  }, [flying]);

  const placed = satellites.map((s, n) => {
    const slot = slotAngle(n);
    const d = s.moons ? GROUP_D : SAT_D;
    const flight = flights[s.id];
    const elapsed = flight ? Math.max(0, (clock - flight.start) / 1000) : 0;
    const flightTime = flight ? LAUNCH.flight * (1 - flight.from) : 0;
    const u = flight && elapsed < flightTime ? flight.from + (1 - flight.from) * easeInOut(elapsed / flightTime) : 1;
    const p: Point = s.way ? approach(slot, WAITING_U) : u < 1 ? approach(slot, u) : at(slot);

    return { s, slot, d, p, flight, u, sinceLanding: flight ? elapsed - flightTime : -1 };
  });

  const sat = ({ s, d, p, sinceLanding }: (typeof placed)[number]) => {
    const mode = s.id === highlight ? ' is-picked' : highlight ? ' is-dim' : '';
    const halo =
      sinceLanding < 0
        ? 0
        : sinceLanding < LAUNCH.haloRise
          ? sinceLanding / LAUNCH.haloRise
          : Math.max(0, 1 - (sinceLanding - LAUNCH.haloRise) / LAUNCH.haloFade);
    const pulse = sinceLanding >= 0 && sinceLanding < LAUNCH.pulse ? sinceLanding / LAUNCH.pulse : -1;

    return (
      <div
        key={s.id}
        className={`pd-orbit__sat is-${s.hue}${mode}${s.off ? ' is-off' : ''}${s.way ? ' is-way' : ''}`}
        data-satellite={s.id}
        style={{ left: p.x, top: p.y, width: d, height: d }}
      >
        {(s.id === highlight || halo > 0) && (
          <span className="pd-orbit__halo" style={s.id === highlight ? undefined : { opacity: halo }} />
        )}
        {pulse >= 0 && (
          <span
            className="pd-orbit__pulse"
            style={{ transform: `scale(${1 + 1.2 * pulse})`, opacity: 0.8 * (1 - pulse) }}
          />
        )}
        {s.off ? (
          <span className="pd-orbit__ghost" />
        ) : (
          <>
            {s.moons > 0 && <Moons d={d} count={s.moons} front={false} />}
            <span className={`pd-orb is-${s.hue}${s.way ? ' is-way' : ''}`}>
              <i className="pd-orb__body" />
            </span>
            {s.moons > 0 && <Moons d={d} count={s.moons} front />}
          </>
        )}
      </div>
    );
  };

  /** The thin line a launch flies on: eight pieces, fainter towards where it started, fading once it has landed. */
  const trail = ({ s, slot, flight, u, sinceLanding }: (typeof placed)[number], front: boolean) => {
    if (!flight) return null;
    const fade = sinceLanding < 0 ? 1 : Math.max(0, 1 - sinceLanding / LAUNCH.trailFade);
    if (!fade) return null;

    return Array.from({ length: 8 }, (_, i) => {
      const a = flight.from + ((u - flight.from) * i) / 8;
      const b = flight.from + ((u - flight.from) * (i + 1)) / 8;
      if (approach(slot, (a + b) / 2).front !== front) return null;
      let d = '';
      for (let j = 0; j <= 10; j++) {
        const q = approach(slot, a + ((b - a) * j) / 10);
        d += `${j ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
      }

      return (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: the eight pieces of a trail are fixed places along it, never reordered
          key={`${s.id}-${i}`}
          className="pd-orbit__trail"
          d={d}
          style={{ strokeOpacity: (0.08 + 0.07 * i) * fade }}
        />
      );
    });
  };

  const ringLabel = at(5.2);

  return (
    <div className="pd-orbit" ref={box} role="img" aria-label={t.orbitGraphicLabel}>
      <svg className="pd-orbit__defs" aria-hidden="true">
        <filter id={marble} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves={2} seed={8} />
          <feDisplacementMap
            in="SourceGraphic"
            scale={Math.round(ORBIT.R * 2 * 0.55)}
            xChannelSelector="R"
            yChannelSelector="B"
          />
          <feGaussianBlur stdDeviation={2.6} />
        </filter>
      </svg>
      <div
        className="pd-orbit__stage"
        style={{ transform: `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})` }}
      >
        <canvas className="pd-orbit__layer" ref={back} />
        <svg className="pd-orbit__layer" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {placed.map((p) => trail(p, false))}
        </svg>
        {placed.filter((p) => !p.p.front).map(sat)}
        <div
          className="pd-orbit__planet"
          style={{ left: ORBIT.cx, top: ORBIT.cy, width: ORBIT.R * 2, height: ORBIT.R * 2 }}
        >
          <span className="pd-orb is-planet">
            <i className="pd-orb__body" style={{ filter: `url(#${marble})` }} />
            <i className="pd-orb__base" />
          </span>
        </div>
        <canvas className="pd-orbit__layer" ref={near} />
        <svg className="pd-orbit__layer" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {placed.map((p) => trail(p, true))}
        </svg>
        {placed.filter((p) => p.p.front).map(sat)}

        <span className="pd-orbit__planet-label" style={{ left: ORBIT.cx, top: ORBIT.cy }}>
          <small>{t.planetYour}</small> {t.planetProduct}
        </span>
        <span className="pd-orbit__ring-label" style={{ left: ringLabel.x, top: ringLabel.y }}>
          <b>Orbito</b> · {t.orbitRing}
        </span>
        {placed.map(({ s, d, p }) => (
          <span
            key={s.id}
            className={`pd-orbit__tag${p.front ? ' is-below' : ' is-above'}${s.way || s.off ? ' is-way' : ''}${
              s.id === highlight ? ' is-picked' : highlight ? ' is-dim' : ''
            }`}
            style={{ left: p.x, top: p.front ? p.y + d / 2 + 10 : p.y - d / 2 - 10 }}
          >
            {s.title}
          </span>
        ))}
      </div>
    </div>
  );
};
