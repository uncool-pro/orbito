import type { ReactNode } from 'react';
import { defineDocs } from '@uncool-pro/orbito-core';

import { PlantPhoto } from './PlantPhoto';

const Box = ({ children, colour }: { children: ReactNode; colour: string }) => (
  <div
    style={{
      width: 200,
      height: 240,
      padding: 'var(--space-3)',
      boxSizing: 'border-box',
      background: colour,
      borderRadius: 'var(--radius-lg)',
      overflow: 'hidden',
      isolation: 'isolate',
    }}
  >
    {children}
  </div>
);

export default defineDocs({
  component: 'PlantPhoto',
  group: 'Plants',
  description:
    'A plant photo filling its box. Photos on a clean light background are blended into the plant colour (multiply, lifted with effect-photo-blend); photos with a room or a wall behind them are framed, so no grey rectangle ever shows. Photos: Unsplash licence, public/photos/SOURCES.md.',
  guidelines: {
    do: [
      'Decide blend or frame once per photo, in the plant data, and keep it everywhere.',
      'Set `focus` so the crop keeps the leaves, not the wall.',
      'Give every photo an alt text with the plant name.',
    ],
    dont: [
      "Don't blend a photo whose background is not near white: it shows as a darker rectangle.",
      "Don't put text over a photo.",
    ],
  },
  variants: [
    {
      name: 'Blend (clean background)',
      render: () => (
        <Box colour="var(--color-plant-sage)">
          <PlantPhoto look={{ colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 30%' }} alt="Monstera" />
        </Box>
      ),
    },
    {
      name: 'Frame (room behind)',
      render: () => (
        <Box colour="var(--color-plant-clay)">
          <PlantPhoto
            look={{ colour: 'clay', photo: 'photos/fiddle-leaf.jpg', fit: 'frame', focus: '30% 20%' }}
            alt="Ficus lyrata"
          />
        </Box>
      ),
    },
  ],
});
