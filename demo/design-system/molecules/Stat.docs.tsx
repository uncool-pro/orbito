import { defineDocs } from '@uncool-pro/orbito-core';

import { Stat } from './Stat';

export default defineDocs({
  component: 'Stat',
  group: 'Lists and cards',
  description:
    'A big number with what it means under it. Use it where the number is the answer people came for: days since watering, the rhythm, users this week.',
  guidelines: {
    do: [
      'Put the unit in the number ("8 days"), the meaning in the label.',
      'Use two or three side by side, not more on a phone.',
    ],
    dont: ["Don't use it for numbers nobody acts on."],
  },
  variants: [
    {
      name: 'On a plant colour (veil)',
      width: 358,
      render: () => (
        <div
          style={{
            display: 'flex',
            gap: 'var(--space-2)',
            padding: 'var(--space-4)',
            background: 'var(--color-plant-sage)',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          <Stat value="8 days" label="since the last watering" ground="bg" />
          <Stat value="Every 7" label="days is its rhythm" ground="veil" />
        </div>
      ),
    },
    { name: 'Surface', width: 200, render: () => <Stat value="7 days" label="until the next watering" /> },
    {
      name: 'With trend, outlined (web)',
      width: 260,
      render: () => <Stat value="12 480" label="Active users" trend="+3.2% this week" outlined />,
    },
  ],
});
