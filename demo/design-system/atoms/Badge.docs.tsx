import { defineDocs } from '@uncool-pro/orbito-core';

import { Badge } from './Badge';

export default defineDocs({
  component: 'Badge',
  group: 'Feedback',
  description:
    'A short status in a pill, 26px high. Status in Leafy is said with words and this badge, never with a plant colour.',
  guidelines: {
    do: [
      'Use ink only for what is due today, so it stays the one loud mark on a screen.',
      'Keep it to two or three words: "Water today", "No interval".',
    ],
    dont: ["Don't make it a button: badges are not pressable."],
  },
  variants: [
    { name: 'Ink (due today)', render: () => <Badge icon="droplet">Water today</Badge> },
    {
      name: 'Veil, on a plant colour',
      render: () => (
        <div
          style={{ padding: 'var(--space-4)', background: 'var(--color-plant-sky)', borderRadius: 'var(--radius-lg)' }}
        >
          <Badge tone="veil">in 4 days</Badge>
        </div>
      ),
    },
    { name: 'Quiet', render: () => <Badge tone="quiet">Complete</Badge> },
    {
      name: 'Danger',
      render: () => (
        <Badge tone="danger" icon="circle-alert">
          No interval
        </Badge>
      ),
    },
  ],
});
