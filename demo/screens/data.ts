/** Fictional data for the mockups. Today is Tuesday, 1 December. Photos: public/photos (Unsplash licence, SOURCES.md). */
import type { PlantLook, WeekDay } from '../design-system';

export type Plant = {
  id: string;
  name: string;
  latin: string;
  room: string;
  /** What is due today, if anything. */
  due?: string;
  /** When the next care is, when nothing is due today. */
  next?: string;
  look: PlantLook;
};

// Blend or frame is decided per photo: blended photos have a clean, light background on every edge that meets the
// colour; framed ones have a room, a wall or a table behind them that would show as a darker rectangle.
export const looks = {
  monstera: { colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 18%' },
  calathea: {
    colour: 'sky',
    photo: 'photos/peperomia.jpg',
    fit: 'frame',
    focus: '48% 55%',
    thumb: { focus: '50% 72%', zoom: 1.9 },
  },
  fern: { colour: 'mint', photo: 'photos/fern.jpg', focus: '50% 30%', thumb: { focus: '50% 25%' } },
  ficus: {
    colour: 'clay',
    photo: 'photos/fiddle-leaf.jpg',
    fit: 'frame',
    focus: '22% 18%',
    thumb: { focus: '28% 30%', zoom: 1.6 },
  },
  pothos: { colour: 'butter', photo: 'photos/golden-pothos.jpg', focus: '50% 35%' },
  snake: { colour: 'lilac', photo: 'photos/snake-plant.jpg', focus: '50% 45%', thumb: { focus: '50% 10%' } },
  aloe: {
    colour: 'lilac',
    photo: 'photos/aloe-vera.jpg',
    fit: 'frame',
    focus: '45% 40%',
    thumb: { focus: '42% 45%', zoom: 1.4 },
  },
  zz: { colour: 'sky', photo: 'photos/zz-plant.jpg', focus: '50% 15%' },
} satisfies Record<string, PlantLook>;

/** The owner's plants, the ones that need care today first. */
export const plants: Plant[] = [
  {
    id: 'monstera',
    name: 'Monstera',
    latin: 'Monstera deliciosa',
    room: 'Living room',
    due: 'Water today',
    look: looks.monstera,
  },
  {
    id: 'calathea',
    name: 'Calathea',
    latin: 'Calathea orbifolia',
    room: 'Bathroom',
    due: 'Mist today',
    look: looks.calathea,
  },
  {
    id: 'fern',
    name: "Bird's nest fern",
    latin: 'Asplenium nidus',
    room: 'Bathroom',
    next: 'tomorrow',
    look: looks.fern,
  },
  { id: 'ficus', name: 'Ficus lyrata', latin: 'Ficus lyrata', room: 'Bedroom', next: 'in 2 days', look: looks.ficus },
  {
    id: 'pothos',
    name: 'Golden pothos',
    latin: 'Epipremnum aureum',
    room: 'Kitchen',
    next: 'in 4 days',
    look: looks.pothos,
  },
  {
    id: 'snake',
    name: 'Snake plant',
    latin: 'Dracaena trifasciata',
    room: 'Living room',
    next: 'in 9 days',
    look: looks.snake,
  },
  { id: 'aloe', name: 'Aloe vera', latin: 'Aloe barbadensis', room: 'Balcony', next: 'in 12 days', look: looks.aloe },
  { id: 'zz', name: 'ZZ plant', latin: 'Zamioculcas zamiifolia', room: 'Office', next: 'in 15 days', look: looks.zz },
];

export const plantById = (id: string) => plants.find((p) => p.id === id)!;

export const week: WeekDay[] = [
  { name: 'Mon', date: 30, tasks: 0 },
  { name: 'Tue', date: 1, tasks: 2 },
  { name: 'Wed', date: 2, tasks: 1 },
  { name: 'Thu', date: 3, tasks: 2 },
  { name: 'Fri', date: 4, tasks: 0 },
  { name: 'Sat', date: 5, tasks: 1 },
  { name: 'Sun', date: 6, tasks: 2 },
];

export const tasks = [
  {
    day: 'Today',
    date: 'Tue 1 Dec',
    items: [
      { title: 'Water Monstera', detail: 'Living room · 300 ml', plant: 'monstera' },
      { title: 'Mist Calathea', detail: 'Bathroom · leaves only', plant: 'calathea' },
    ],
  },
  {
    day: 'Tomorrow',
    date: 'Wed 2 Dec',
    items: [{ title: "Water Bird's nest fern", detail: 'Bathroom · 200 ml, around the crown', plant: 'fern' }],
  },
  {
    day: 'Thursday',
    date: '3 Dec',
    items: [
      { title: 'Water Ficus lyrata', detail: 'Bedroom · 500 ml', plant: 'ficus' },
      { title: 'Rotate Snake plant', detail: 'Living room · a quarter turn', plant: 'snake' },
    ],
  },
  {
    day: 'Saturday',
    date: '5 Dec',
    items: [{ title: 'Water Golden pothos', detail: 'Kitchen · 250 ml', plant: 'pothos' }],
  },
  {
    day: 'Sunday',
    date: '6 Dec',
    items: [
      { title: 'Feed Monstera', detail: 'Living room · half-strength fertiliser', plant: 'monstera' },
      { title: 'Feed Ficus lyrata', detail: 'Bedroom · half-strength fertiliser', plant: 'ficus' },
    ],
  },
];

export const rooms = [
  { name: 'Living room', light: 'Bright, indirect', plants: ['monstera', 'snake'] },
  { name: 'Bathroom', light: 'Low, humid', plants: ['calathea', 'fern'] },
  { name: 'Bedroom', light: 'Morning sun', plants: ['ficus'] },
  { name: 'Kitchen', light: 'Bright', plants: ['pothos'] },
  { name: 'Balcony', light: 'Full sun', plants: ['aloe'] },
  { name: 'Office', light: 'Shade', plants: ['zz'] },
];

export const reminders = [
  { title: 'Watering', when: 'Every morning at 8:00', icon: 'droplet', on: true },
  { title: 'Misting', when: 'Tuesdays and Fridays', icon: 'droplets', on: true },
  { title: 'Fertilising', when: 'First Sunday of the month', icon: 'leaf', on: true },
  { title: 'Weekly check', when: 'Saturdays at 10:00', icon: 'sun', on: false },
] as const;

export const history = [
  { date: '23 Nov', what: 'Watered', note: '300 ml' },
  { date: '16 Nov', what: 'Watered', note: '300 ml' },
  { date: '9 Nov', what: 'Watered', note: '250 ml' },
  { date: '1 Nov', what: 'Fed', note: 'Half-strength fertiliser' },
];

/** The care templates of the admin catalogue (species, not one person's plants). */
export const catalogue: {
  id: string;
  name: string;
  latin: string;
  look: PlantLook;
  water?: string;
  light: string;
  owners: string;
  updated: string;
}[] = [
  {
    id: 'monstera',
    name: 'Monstera',
    latin: 'Monstera deliciosa',
    look: looks.monstera,
    water: '7 days',
    light: 'Bright, indirect',
    owners: '4 812',
    updated: '28 Nov',
  },
  {
    id: 'snake',
    name: 'Snake plant',
    latin: 'Dracaena trifasciata',
    look: looks.snake,
    water: '14 days',
    light: 'Any',
    owners: '6 245',
    updated: '12 Nov',
  },
  {
    id: 'pothos',
    name: 'Golden pothos',
    latin: 'Epipremnum aureum',
    look: looks.pothos,
    water: '9 days',
    light: 'Any',
    owners: '5 920',
    updated: '3 Nov',
  },
  {
    id: 'spider',
    name: 'Spider plant',
    latin: 'Chlorophytum comosum',
    look: { colour: 'butter' },
    light: 'Bright, indirect',
    owners: '2 318',
    updated: '30 Nov',
  },
  {
    id: 'ficus',
    name: 'Ficus lyrata',
    latin: 'Ficus lyrata',
    look: looks.ficus,
    water: '10 days',
    light: 'Bright',
    owners: '3 377',
    updated: '21 Nov',
  },
  {
    id: 'zz',
    name: 'ZZ plant',
    latin: 'Zamioculcas zamiifolia',
    look: looks.zz,
    water: '18 days',
    light: 'Shade',
    owners: '3 102',
    updated: '2 Oct',
  },
  {
    id: 'lily',
    name: 'Peace lily',
    latin: 'Spathiphyllum wallisii',
    look: { colour: 'mint' },
    light: 'Shade',
    owners: '2 004',
    updated: '29 Nov',
  },
  {
    id: 'aloe',
    name: 'Aloe vera',
    latin: 'Aloe barbadensis',
    look: looks.aloe,
    water: '18 days',
    light: 'Full sun',
    owners: '2 870',
    updated: '9 Oct',
  },
  {
    id: 'calathea',
    name: 'Calathea',
    latin: 'Calathea orbifolia',
    look: looks.calathea,
    water: '5 days',
    light: 'Indirect',
    owners: '2 106',
    updated: '25 Nov',
  },
  {
    id: 'pearls',
    name: 'String of pearls',
    latin: 'Curio rowleyanus',
    look: { colour: 'sage' },
    light: 'Bright',
    owners: '1 412',
    updated: '27 Nov',
  },
  {
    id: 'fern',
    name: "Bird's nest fern",
    latin: 'Asplenium nidus',
    look: looks.fern,
    water: '5 days',
    light: 'Shade',
    owners: '1 390',
    updated: '18 Nov',
  },
  {
    id: 'paradise',
    name: 'Bird of paradise',
    latin: 'Strelitzia nicolai',
    look: { colour: 'clay' },
    light: 'Full sun',
    owners: '988',
    updated: '26 Nov',
  },
  {
    id: 'pilea',
    name: 'Pilea',
    latin: 'Pilea peperomioides',
    look: { colour: 'sky' },
    water: '7 days',
    light: 'Bright, indirect',
    owners: '1 274',
    updated: '14 Oct',
  },
  {
    id: 'alocasia',
    name: 'Alocasia',
    latin: 'Alocasia amazonica',
    look: { colour: 'lilac' },
    light: 'Bright, indirect',
    owners: '731',
    updated: '24 Nov',
  },
];

/** What people added most this week, for the admin dashboard. */
export const mostAdded = [
  { id: 'monstera', added: 1284 },
  { id: 'snake', added: 1102 },
  { id: 'pothos', added: 956 },
  { id: 'zz', added: 721 },
  { id: 'ficus', added: 640 },
  { id: 'calathea', added: 512 },
];
