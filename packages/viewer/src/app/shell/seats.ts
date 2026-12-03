import type { IconName } from '../icons';

/**
 * Seats: the point of view a person takes in Orbito. The frame stays the same (the board, the top bar, the island at
 * the bottom); a seat says what fills the slots of that frame: the left drawer, the right panel, the overlays on the
 * canvas. Changing seat changes what you see of the same project, never the project.
 *
 * A seat is data, a short list of choices the shell reads (`useSeat()`); there is no code to load and no `if (dev)`
 * in the components. A new seat is one more entry here, with its label in `i18n.ts`.
 */
export type SeatId = 'product' | 'dev';

export type Seat = {
  id: SeatId;
  /** Key of the label in the interface texts (`i18n.ts`). */
  label: 'seatProduct' | 'seatDev';
  /** Key of the longer description, shown as the hint of the switch. */
  hint: 'seatProductHint' | 'seatDevHint';
  icon: IconName;
  /** A satellite feature that has to be on for this seat to exist; none means always there. */
  feature?: string;
  /** What the left drawer shows. */
  drawer: 'trees';
  /** The right panel: what the screen is and was agreed on it, or its code. */
  inspector: 'screen' | 'code';
  /** What the seat draws over the canvas and the screens. */
  overlays: { measure: boolean; paths: boolean };
};

export const SEATS: readonly Seat[] = [
  {
    id: 'product',
    label: 'seatProduct',
    hint: 'seatProductHint',
    icon: 'monitor',
    drawer: 'trees',
    inspector: 'screen',
    overlays: { measure: false, paths: false },
  },
  {
    id: 'dev',
    label: 'seatDev',
    hint: 'seatDevHint',
    icon: 'code',
    feature: 'dev-mode',
    drawer: 'trees',
    inspector: 'code',
    overlays: { measure: true, paths: true },
  },
];

export const DEFAULT_SEAT: SeatId = 'product';

export const seatById = (id: SeatId): Seat => SEATS.find((s) => s.id === id) ?? (SEATS[0] as Seat);

/** The part of the project data that says which satellites are on and what they add (`Team` has it from 0.9.71). */
export type SeatSource =
  | { satellites?: ReadonlyArray<{ id?: string; features?: readonly string[] }> }
  | null
  | undefined;

/**
 * The seats this project offers. `product` always. A seat that needs a feature is offered when some satellite that is
 * on brings it. When the project data says nothing about features (a project not updated since they exist), every seat
 * is offered, as it was when dev mode was a switch for everyone.
 */
export const availableSeats = (source: SeatSource): Seat[] => {
  const list = source?.satellites;
  const known = !!list?.some((s) => Array.isArray(s.features));

  return SEATS.filter(
    (seat) => !seat.feature || !known || !!list?.some((s) => s.features?.includes(seat.feature as string)),
  );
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
