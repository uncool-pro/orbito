import { defineDocs } from '@uncool-pro/orbito-core';

import { Button } from '../atoms/Button';
import { ActionBar } from './ActionBar';

export default defineDocs({
  component: 'ActionBar',
  group: 'Navigation',
  description:
    'The bottom of a task screen: the main button at a normal 52px, inside the screen margins and above the home indicator. Never a slab across half the screen.',
  guidelines: {
    do: [
      'One full-width primary button, or a secondary and a primary side by side.',
      'Use the bar ground when content scrolls under it.',
    ],
    dont: ["Don't stack more than two buttons: a third choice belongs in the screen."],
  },
  variants: [
    {
      name: 'One action, on the ground',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-bg)' }}>
          <ActionBar>
            <Button full>Save plant</Button>
          </ActionBar>
        </div>
      ),
    },
    {
      name: 'Two actions',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-bg)' }}>
          <ActionBar>
            <Button variant="secondary" icon="pencil" full>
              Edit
            </Button>
            <Button icon="droplet" full>
              Water now
            </Button>
          </ActionBar>
        </div>
      ),
    },
    {
      name: 'On a plant colour (no ground)',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-plant-sage)' }}>
          <ActionBar ground="none">
            <Button icon="droplet" full>
              Mark as watered
            </Button>
          </ActionBar>
        </div>
      ),
    },
  ],
});
