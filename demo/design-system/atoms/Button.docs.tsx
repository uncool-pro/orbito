import type { ReactNode } from 'react';
import { defineDocs } from '@uncool-pro/orbito-core';

import { Button } from './Button';

const OnSage = ({ children }: { children: ReactNode }) => (
  <div style={{ padding: 'var(--space-4)', background: 'var(--color-plant-sage)', borderRadius: 'var(--radius-lg)' }}>
    {children}
  </div>
);

export default defineDocs({
  component: 'Button',
  group: 'Buttons',
  description:
    'Starts an action or opens another screen. 52px high as the main button of a phone screen, 44px (size sm) in a bar or on a web page, a 16px radius, never a slab: in a bottom bar it takes the width of the row, with the screen margins around it.',
  guidelines: {
    do: [
      'One primary (ink) button per screen area: the most likely next step.',
      'Start the label with a verb: "Mark as watered", "Save plant".',
      'Use tonal on a plant colour, where a white secondary button would look stuck on.',
    ],
    dont: [
      "Don't put two primary buttons next to each other: make one secondary.",
      "Don't make the main button taller or wider than the row it sits in.",
    ],
  },
  variants: [
    { name: 'Primary', render: () => <Button>Save plant</Button> },
    { name: 'Primary with icon', render: () => <Button icon="droplet">Mark as watered</Button> },
    { name: 'Secondary', render: () => <Button variant="secondary">Edit</Button> },
    {
      name: 'Tonal, on a plant colour',
      render: () => (
        <OnSage>
          <Button variant="tonal" icon="pencil">
            Edit
          </Button>
        </OnSage>
      ),
    },
    { name: 'Ghost', render: () => <Button variant="ghost">Back to Monstera</Button> },
    { name: 'Disabled', render: () => <Button disabled>Save plant</Button> },
    {
      name: 'Small (web)',
      render: () => (
        <Button size="sm" icon="plus">
          Add plant
        </Button>
      ),
    },
    {
      name: 'Small secondary (web)',
      render: () => (
        <Button size="sm" variant="secondary" icon="chevron-left">
          Dashboard
        </Button>
      ),
    },
    { name: 'Full width', width: 358, render: () => <Button full>Back to my plants</Button> },
  ],
});
