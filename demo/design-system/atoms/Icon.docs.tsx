import { defineDocs } from '@uncool-pro/orbito-core';

import { Icon, iconNames } from './Icon';
import { Text } from './Text';

export default defineDocs({
  component: 'Icon',
  description:
    'Line icons from Lucide (ISC, notice in Icon.tsx) on a 24px grid, 2px stroke, in the colour of the text around them.',
  guidelines: {
    do: [
      'Pair an icon with a text label, or give it a `label` when it stands alone.',
      'A new icon comes from the same Lucide version, added to Icon.tsx.',
    ],
    dont: ["Don't scale icons below 16px, fill them or draw your own shapes next to these."],
  },
  variants: [
    {
      name: 'Set',
      width: 520,
      render: () => (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 'var(--space-4)',
            color: 'var(--color-ink)',
          }}
        >
          {iconNames.map((n) => (
            <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Icon name={n} label={n} />
              <Text variant="label" tone="muted">
                {n}
              </Text>
            </div>
          ))}
        </div>
      ),
    },
    {
      name: 'Sizes 16 · 20 · 24 · 32',
      render: () => (
        <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'end', color: 'var(--color-ink)' }}>
          <Icon name="leaf" size={16} />
          <Icon name="leaf" size={20} />
          <Icon name="leaf" />
          <Icon name="leaf" size={32} />
        </div>
      ),
    },
  ],
});
