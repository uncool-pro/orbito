import { useT } from '../i18n';

export type OrbitSatellite = {
  id: string;
  title: string;
  /** Tiny moons around it (a group: the product trio has three). */
  moons?: number;
  /** Not on: drawn as a dashed ring, only so a profile can show where the satellite would sit. */
  off?: true;
};

export type OrbitGraphicProps = {
  /** The satellites that are on, in a stable order: each keeps its place on the orbit when another is switched. */
  satellites: readonly OrbitSatellite[];
  /** The one being looked at; it is marked and the others recede. */
  highlight?: string;
};

const W = 640;
const H = 440;
const CX = W / 2;
const CY = H / 2;
const RX = 250;
const RY = 140;

/** Where the nth of `count` satellites sits on the orbit: spread round it, the first one lower right. */
const place = (n: number, count: number) => {
  const angle = 0.2 * Math.PI + (n * 2 * Math.PI) / Math.max(count, 3);

  return { x: CX + RX * Math.cos(angle), y: CY + RY * Math.sin(angle) };
};

/**
 * The picture of the orbit: the product in the middle, one orbit, the satellites that are on. A placeholder on purpose:
 * plain shapes from the interface's tokens, nothing that says what a satellite is for. The final picture comes later and
 * replaces only this component, so everything that draws it goes through these props.
 */
export const OrbitGraphic = ({ satellites, highlight }: OrbitGraphicProps) => {
  const t = useT();

  return (
    <svg className="pd-orbit" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.orbitGraphicLabel}>
      <defs>
        <radialGradient id="pd-orbit-planet" cx="35%" cy="30%" r="80%">
          <stop offset="0" className="pd-orbit__planet-a" />
          <stop offset="1" className="pd-orbit__planet-b" />
        </radialGradient>
      </defs>
      <ellipse className="pd-orbit__ring" cx={CX} cy={CY} rx={RX} ry={RY} />
      <text className="pd-orbit__ring-label" x={CX + RX - 6} y={CY - RY * 0.55} textAnchor="end">
        orbito
      </text>
      <circle className="pd-orbit__planet" cx={CX} cy={CY} r={72} fill="url(#pd-orbit-planet)" />
      <text className="pd-orbit__planet-label" x={CX} y={CY + 6} textAnchor="middle">
        {t.yourProduct}
      </text>
      {satellites.map((s, i) => {
        const { x, y } = place(i, satellites.length);
        const mode = s.id === highlight ? 'is-picked' : highlight ? 'is-dim' : '';
        const width = s.title.length * 7 + 22;

        return (
          <g key={s.id} className={`pd-orbit__sat ${mode}${s.off ? ' is-off' : ''}`} data-satellite={s.id}>
            {s.id === highlight && <circle className="pd-orbit__halo" cx={x} cy={y} r={20} />}
            <circle className="pd-orbit__disc" cx={x} cy={y} r={12} />
            {Array.from({ length: s.moons ?? 0 }, (_, m) => {
              const a = -0.9 + m * 1.35;

              return (
                <circle
                  // biome-ignore lint/suspicious/noArrayIndexKey: the moons are anonymous and never reorder
                  key={m}
                  className="pd-orbit__moon"
                  cx={x + 21 * Math.cos(a)}
                  cy={y + 21 * Math.sin(a)}
                  r={4}
                />
              );
            })}
            <rect className="pd-orbit__tag" x={x - width / 2} y={y + 28} width={width} height={24} rx={12} />
            <text className="pd-orbit__tag-text" x={x} y={y + 44} textAnchor="middle">
              {s.title}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
