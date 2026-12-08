import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { useT } from '../i18n';
import type { OrbitSatellite } from './model';
import {
  approach,
  at,
  easeOut,
  GROUP_D,
  H,
  hiddenByPlanet,
  LAUNCH,
  moonPlaces,
  moonRing,
  OMEGA,
  ORBIT,
  orbitDust,
  type Point,
  SAT_D,
  slotAngle,
  smooth,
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

/** A satellite that has just come onto the orbit: when it set off (seconds, the orbit's own clock) and from where on its road. */
type Flight = { start: number; from: number };

/** The seconds the flight itself takes, and until everything of the launch (trail, halo, pulse) is gone. */
const flightTime = (f: Flight) => LAUNCH.flight * (1 - f.from);
const total = (f: Flight) => flightTime(f) + Math.max(LAUNCH.haloRise + LAUNCH.haloFade, LAUNCH.trailFade);

/** The trail of a launch is this many pieces, fainter towards where it started. */
const PIECES = 8;

/**
 * The orbit's clock, in seconds: it only runs while the picture is drawn and the tab is shown, and it is kept when the
 * picture is left and come back to, so the satellites do not jump to their old places.
 */
let clock = 0;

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

/** The elements of one satellite that the loop moves. */
type Parts = { sat?: HTMLElement; tag?: HTMLElement; halo?: HTMLElement; pulse?: HTMLElement; trail?: SVGGElement };

/**
 * The picture of the orbit (direction E, Jakub and a UI designer, 3.12.2026): your product as a marbled planet in the
 * middle, Orbito as an orbit of fine dust, each satellite an orb in its own hue (`hueOf`), a group with its moons. The
 * satellites drift along the orbit, all at one speed (a round in 90 seconds, like on the website), and a satellite
 * that comes on is sent in from the bottom-right corner on a smooth road, a thin line behind it, and lands with a soft
 * halo and one pulse. With reduced motion nothing moves and it simply appears.
 *
 * One animation frame loop moves everything by setting transforms on the elements: React draws the picture once and
 * again only when the satellites change, never per frame. The dust stays still (15 000 grains are too many to redraw
 * every frame). Depth is a z-index the loop sets: behind the planet on the far half of the orbit, over it on the near
 * half and on the road. Layers, back to front: far dust, satellites behind, the planet, near dust, the road and the
 * satellites in front, the name tags.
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

  // what the loop reads: the satellites, the one picked, the flights under way, the elements to move
  const list = useRef(satellites);
  const picked = useRef(highlight);
  list.current = satellites;
  picked.current = highlight;
  const flightsRef = useRef<Record<string, Flight>>({});
  const [flights, setFlights] = useState<Record<string, Flight>>({});
  const parts = useRef(new Map<string, Parts>());
  const bind =
    <K extends keyof Parts>(id: string, key: K) =>
    (el: Parts[K] | null) => {
      const mine = parts.current.get(id) ?? {};
      mine[key] = el ?? undefined;
      parts.current.set(id, mine);
    };

  // a launch: whatever has come fully onto the orbit since the last picture is sent in. A switch reloads the page (the
  // project's satellite files changed), so the last picture is kept for this tab; the very first one never flies
  const landed = useRef<Map<string, boolean> | null>(null);
  useLayoutEffect(() => {
    const now = new Map(satellites.filter((s) => !s.off).map((s) => [s.id, Boolean(s.way)]));
    const before = landed.current ?? lastPicture();
    landed.current = now;
    keepPicture(now);
    if (!before || reducedMotion()) return;
    const fresh: Record<string, Flight> = {};
    for (const [id, way] of now)
      if (!way && before.get(id) !== false) fresh[id] = { start: clock, from: before.has(id) ? WAITING_U : 0 };
    if (Object.keys(fresh).length) {
      flightsRef.current = { ...flightsRef.current, ...fresh };
      setFlights(flightsRef.current);
    }
  }, [satellites]);

  /** Puts every moving part where the clock says: the only place the picture moves. */
  const draw = useCallback(() => {
    const flying = flightsRef.current;
    let over = false;
    list.current.forEach((s, n) => {
      const mine = parts.current.get(s.id);
      if (!mine?.sat) return;
      const slot = slotAngle(n);
      // the others recede while one is being looked at
      const recede = picked.current && s.id !== picked.current ? 0.45 : 1;
      const d = s.moons ? GROUP_D : SAT_D;
      const flight = flying[s.id];
      const a = slot + OMEGA * clock;
      let road = a;
      let p: Point;
      let depth = 1;
      let sinceLanding = -1;
      let u = 1;
      let fade = 1;
      if (s.way) {
        // waiting on the road: where its flight will end if it were sent now
        p = approach(slot + OMEGA * (clock + LAUNCH.flight * (1 - WAITING_U)), WAITING_U);
      } else if (flight) {
        const length = flightTime(flight);
        const elapsed = Math.max(0, clock - flight.start);
        sinceLanding = elapsed - length;
        u = elapsed < length ? flight.from + (1 - flight.from) * easeOut(elapsed / length) : 1;
        // the place it lands is where the orbit will have carried the slot by then
        road = slot + OMEGA * (flight.start + length);
        p = u < 1 ? approach(road, u) : at(a);
        fade = smooth(0, 0.1, u);
        if (clock - flight.start >= total(flight)) over = true;
      } else {
        p = at(a);
      }
      if (!s.way && u >= 1) depth = smooth(-0.25, 0.25, Math.sin(a));
      const front = s.way || u < 1 ? true : p.front;

      mine.sat.style.translate = `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`;
      mine.sat.style.zIndex = front ? '4' : '1';
      mine.sat.style.opacity = (fade * recede).toFixed(3);

      if (mine.tag) {
        const gap = d / 2 + 10;
        // the tag slides from above (far half) to below (near half) as the satellite goes round
        const hid = front ? 0 : hiddenByPlanet(p, d);
        mine.tag.style.translate = `${p.x.toFixed(2)}px ${(p.y + (2 * depth - 1) * gap).toFixed(2)}px`;
        mine.tag.style.transform = `translate(-50%, ${(-(1 - depth) * 100).toFixed(1)}%)`;
        mine.tag.style.opacity = ((1 - smooth(0.4, 0.8, hid)) * fade * recede).toFixed(3);
      }

      if (!flight) return;
      if (mine.halo && s.id !== picked.current) {
        const halo =
          sinceLanding < 0
            ? 0
            : sinceLanding < LAUNCH.haloRise
              ? sinceLanding / LAUNCH.haloRise
              : Math.max(0, 1 - (sinceLanding - LAUNCH.haloRise) / LAUNCH.haloFade);
        mine.halo.style.opacity = halo.toFixed(3);
      }
      if (mine.pulse) {
        const pulse = sinceLanding >= 0 && sinceLanding < LAUNCH.pulse ? sinceLanding / LAUNCH.pulse : -1;
        mine.pulse.style.transform = `scale(${(1 + 1.2 * Math.max(0, pulse)).toFixed(3)})`;
        mine.pulse.style.opacity = pulse < 0 ? '0' : (0.8 * (1 - pulse)).toFixed(3);
      }
      if (mine.trail) {
        const faded = sinceLanding < 0 ? 1 : Math.max(0, 1 - sinceLanding / LAUNCH.trailFade);
        const pieces = mine.trail.children;
        for (let i = 0; i < PIECES; i++) {
          const piece = pieces[i] as SVGPathElement | undefined;
          if (!piece) continue;
          if (!faded) {
            piece.setAttribute('d', '');
            continue;
          }
          const from = flight.from + ((u - flight.from) * i) / PIECES;
          const to = flight.from + ((u - flight.from) * (i + 1)) / PIECES;
          let path = '';
          for (let j = 0; j <= 10; j++) {
            const q = approach(road, from + ((to - from) * j) / 10);
            path += `${j ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
          }
          piece.setAttribute('d', path);
          piece.style.strokeOpacity = ((0.08 + 0.07 * i) * faded).toFixed(3);
        }
      }
    });
    if (over) {
      flightsRef.current = Object.fromEntries(Object.entries(flying).filter(([, f]) => clock - f.start < total(f)));
      setFlights(flightsRef.current);
    }
  }, []);

  // after every render the parts stand where the clock says before anything is painted
  useLayoutEffect(draw);

  // the loop: one animation frame callback, stopped while the tab is hidden and when the picture goes away; with
  // reduced motion there is no loop and the clock never moves
  useEffect(() => {
    if (reducedMotion()) return;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      // a long gap (a slow frame) never throws the satellites forward
      clock += last ? Math.min(0.1, (time - last) / 1000) : 0;
      last = time;
      draw();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (!frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };
    run();
    document.addEventListener('visibilitychange', run);

    return () => {
      document.removeEventListener('visibilitychange', run);
      cancelAnimationFrame(frame);
      frame = 0;
    };
  }, [draw]);

  const sat = (s: OrbitSatellite) => {
    const d = s.moons ? GROUP_D : SAT_D;
    const mode = s.id === highlight ? ' is-picked' : highlight ? ' is-dim' : '';
    const flight = flights[s.id];

    return (
      <div
        key={s.id}
        ref={bind(s.id, 'sat')}
        className={`pd-orbit__sat is-${s.hue}${mode}${s.off ? ' is-off' : ''}${s.way ? ' is-way' : ''}`}
        data-satellite={s.id}
        style={{ width: d, height: d }}
      >
        {(s.id === highlight || flight) && (
          <span
            ref={bind(s.id, 'halo')}
            className="pd-orbit__halo"
            style={s.id === highlight ? undefined : { opacity: 0 }}
          />
        )}
        {flight && <span ref={bind(s.id, 'pulse')} className="pd-orbit__pulse" style={{ opacity: 0 }} />}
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
        <canvas className="pd-orbit__layer is-far" ref={back} />
        <div
          className="pd-orbit__planet"
          style={{ left: ORBIT.cx, top: ORBIT.cy, width: ORBIT.R * 2, height: ORBIT.R * 2 }}
        >
          <span className="pd-orb is-planet">
            <i className="pd-orb__body" style={{ filter: `url(#${marble})` }} />
            <i className="pd-orb__base" />
          </span>
        </div>
        <canvas className="pd-orbit__layer is-near" ref={near} />
        <svg className="pd-orbit__layer is-road" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {satellites
            .filter((s) => flights[s.id])
            .map((s) => (
              <g key={s.id} ref={bind(s.id, 'trail')}>
                {Array.from({ length: PIECES }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of a trail are fixed places along it, never reordered
                  <path key={i} className="pd-orbit__trail" />
                ))}
              </g>
            ))}
        </svg>
        {satellites.map(sat)}

        <span className="pd-orbit__planet-label" style={{ left: ORBIT.cx, top: ORBIT.cy }}>
          <small>{t.planetYour}</small> {t.planetProduct}
        </span>
        <span className="pd-orbit__ring-label" style={{ left: ringLabel.x, top: ringLabel.y }}>
          <b>Orbito</b> · {t.orbitRing}
        </span>
        {satellites.map((s) => (
          <span
            key={s.id}
            ref={bind(s.id, 'tag')}
            className={`pd-orbit__tag${s.way || s.off ? ' is-way' : ''}${
              s.id === highlight ? ' is-picked' : highlight ? ' is-dim' : ''
            }`}
          >
            {s.title}
          </span>
        ))}
      </div>
    </div>
  );
};
