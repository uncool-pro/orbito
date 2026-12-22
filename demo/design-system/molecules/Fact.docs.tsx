import { defineDocs } from '@uncool-pro/orbito-core';

import { Fact } from './Fact';

export default defineDocs({
  component: 'Fact',
  group: 'Lists and cards',
  description: 'One fact about a plant on a white card: a small label with an icon, and the value under it.',
  guidelines: {
    do: ['Put two side by side: they read as a pair (room and light).'],
    dont: ["Don't use it for a number that is the point: that is a Stat."],
  },
  variants: [
    {
      name: 'Pair',
      width: 358,
      render: () => (
        <div
          style={{ display: 'flex', gap: 'var(--space-2)', padding: 'var(--space-3)', background: 'var(--color-bg)' }}
        >
          <Fact icon="house" label="Room" value="Living room" />
          <Fact icon="sun" label="Light" value="Bright, indirect" />
        </div>
      ),
    },
  ],
});
