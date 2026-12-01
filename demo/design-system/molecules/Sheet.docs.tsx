import { defineDocs } from '@uncool-pro/orbito-core';

import { Text } from '../atoms/Text';
import { Sheet } from './Sheet';

export default defineDocs({
  component: 'Sheet',
  description:
    "The off-white sheet that rises over a plant's coloured hero and holds the rest of its screen: facts, notes, history.",
  guidelines: {
    do: ['Start it right under the hero, so the colour ends with a rounded edge.'],
    dont: ["Don't put a sheet on the plain ground: there is nothing for it to rise over."],
  },
  variants: [
    {
      name: 'Over a plant colour',
      width: 390,
      render: () => (
        <div style={{ paddingTop: 'var(--space-7)', background: 'var(--color-plant-sage)' }}>
          <Sheet>
            <Text variant="title">Care notes</Text>
            <Text tone="muted">Let the top 3 cm of soil dry out between waterings.</Text>
          </Sheet>
        </div>
      ),
    },
  ],
});
