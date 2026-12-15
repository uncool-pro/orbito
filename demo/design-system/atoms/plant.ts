/** The six plant colours. A colour names a plant (it is its identity on every screen), never a status. */
export const plantColours = ['sage', 'butter', 'sky', 'clay', 'mint', 'lilac'] as const;

export type PlantColour = (typeof plantColours)[number];

/**
 * How a plant looks in Leafy: its colour and, when there is one, its photo.
 * - `blend`: the photo has a clean light background, so it is multiplied into the colour and the background disappears.
 * - `frame`: the background is a room or a wall that would show as a rectangle, so the photo sits framed inside the colour.
 * `focus` is the part of the photo to keep when it is cropped (CSS object-position). `thumb` overrides it for the small
 * square thumbs, where another part may have to go (a table under the pot) or the plant needs a tighter crop (`zoom`).
 */
export type PlantLook = {
  colour: PlantColour;
  photo?: string;
  fit?: 'blend' | 'frame';
  focus?: string;
  thumb?: { focus?: string; zoom?: number };
};

/** The CSS value of a plant colour token. */
export const colourOf = (colour: PlantColour) => `var(--color-plant-${colour})`;
