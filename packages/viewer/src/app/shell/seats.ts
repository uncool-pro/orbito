import { activeFeatures } from '@uncool-pro/orbito-core';
import type { ChangeView, SatelliteFeature, SatelliteView } from '@uncool-pro/orbito-core';

import type { IconName } from '../icons';

/**
 * Seats: the point of view a person takes in Orbito (people read it as the "mode": the Mode picker on the island). The frame stays the same (the board, the top bar, the island at
 * the bottom); a seat says what fills the slots of that frame: the left drawer, the right panel, the overlays on the
 * canvas. Changing seat changes what you see of the same project, never the project.
 *
 * A seat is data, a short list of choices the shell reads (`useSeat()`); there is no code to load and no `if (dev)`
 * in the components. A new seat is one more entry here, with its label in `i18n.ts`.
 */
export type SeatId = 'product' | 'dev' | 'rapid';

export type Seat = {
  id: SeatId;
  /** Key of the label in the interface texts (`i18n.ts`). */
  label: 'seatProduct' | 'seatDev' | 'seatRapid';
  /** Key of the longer description, shown as the hint of the switch. */
  hint: 'seatProductHint' | 'seatDevHint' | 'seatRapidHint';
  icon: IconName;
  /** A satellite feature that has to be on for this seat to exist; none means always there. */
  feature?: SatelliteFeature;
  /** What the left drawer shows: the project and the design system (`trees`), or only the project's pages (`pages`). */
  drawer: 'trees' | 'pages';
  /** The right panel: what the screen is and was agreed on it, its code, or none (the screens take the room). */
  inspector: 'screen' | 'code' | 'none';
  /**
   * The pills the team turned on for a feature (work status, handover stage): changed here (`edit`, Product) or only
   * shown (`read`, Dev: a developer sees what is ready, the trio decides it).
   */
  pills: 'edit' | 'read';
  /** What the seat draws over the canvas and the screens. */
  overlays: { measure: boolean; paths: boolean };
  /** The prototype offers each screen's note, why it is like this (`<id>.why.md`), for whoever presents it. */
  notes: boolean;
  /** Which screens the board and the prototype open on until the person chooses: everything waiting (`latest`) or what is approved. */
  changes: ChangeView;
};

export const SEATS: readonly Seat[] = [
  {
    id: 'product',
    label: 'seatProduct',
    hint: 'seatProductHint',
    icon: 'monitor',
    drawer: 'trees',
    inspector: 'screen',
    pills: 'edit',
    overlays: { measure: false, paths: false },
    notes: false,
    changes: 'latest',
  },
  {
    id: 'dev',
    label: 'seatDev',
    hint: 'seatDevHint',
    icon: 'code',
    feature: 'dev-mode',
    drawer: 'trees',
    inspector: 'code',
    pills: 'read',
    overlays: { measure: true, paths: true },
    notes: false,
    changes: 'approved',
  },
  {
    // a rapid prototype: the screens and the way through them, nothing of the product process around them
    id: 'rapid',
    label: 'seatRapid',
    hint: 'seatRapidHint',
    icon: 'zap',
    feature: 'rapid-mode',
    drawer: 'pages',
    inspector: 'none',
    pills: 'read',
    overlays: { measure: false, paths: false },
    notes: true,
    changes: 'latest',
  },
];

export const DEFAULT_SEAT: SeatId = 'product';

export const seatById = (id: SeatId): Seat => SEATS.find((s) => s.id === id) ?? (SEATS[0] as Seat);

/** The satellites of the project, as the board gets them (`satellites` of the virtual module); `null` before satellites. */
export type SeatSource = readonly SatelliteView[] | null | undefined;

/**
 * The seats this project offers. `product` always. A seat that needs a feature is offered exactly when that feature is
 * active, as `activeFeatures` (core) says: a satellite that is on for this person brings it (Dev brings `dev-mode`,
 * Rapid Prototyping `rapid-mode`),
 * the team's own version of that satellite keeps it, and a personal launch counts like a team choice. No other place
 * decides this. A project an older Orbito set up has no satellites list: there every seat is offered, as it was when
 * dev mode was a switch for everyone (the rapid seat, which came later, is not).
 */
export const availableSeats = (satellites: SeatSource): Seat[] => {
  // the rapid mode came with satellites: a project from before them keeps the two seats it had
  if (!satellites) return SEATS.filter((seat) => seat.feature !== 'rapid-mode');
  const active = new Set<string>(activeFeatures(satellites));

  return SEATS.filter((seat) => !seat.feature || active.has(seat.feature));
};

export const SEAT_KEY = 'pd.seat';
const OLD_DEV_KEY = 'pd.devMode';

const isSeatId = (v: string | null): v is SeatId => SEATS.some((s) => s.id === v);

/**
 * The seat remembered on this computer. Before seats, dev mode was a switch (`pd.devMode`): someone who left it on
 * sits in `dev` once, and the choice moves to `pd.seat` (the old key is switched off, so a later change is not undone).
 */
export const recallSeat = (
  recall: (key: string) => string | null,
  remember: (key: string, value: string) => void,
): SeatId => {
  const saved = recall(SEAT_KEY);

  if (isSeatId(saved)) return saved;
  if (recall(OLD_DEV_KEY) === '1') {
    remember(SEAT_KEY, 'dev');
    remember(OLD_DEV_KEY, '0');

    return 'dev';
  }

  return DEFAULT_SEAT;
};

/** The remembered choice, or `product` when this project does not offer that seat. */
export const seatFor = (chosen: SeatId, available: readonly Seat[]): Seat =>
  available.find((s) => s.id === chosen) ?? seatById(DEFAULT_SEAT);
