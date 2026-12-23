import { defineDocs } from '@uncool-pro/orbito-core';

import { IconButton } from './IconButton';

export default defineDocs({
  component: 'IconButton',
  group: 'Buttons',
  description:
    'A round 44×44 button with one icon: back, search, add, edit. The circle is the touch target, so it is never smaller, even when the icon is.',
  guidelines: {
    do: [
      'Use the tinted look for back: a clear button, never a bare "‹".',
      'Give every icon button a label (it is what screen readers say and what the tooltip shows).',
      'Use filled (ink) for the one creating action of a tab root, e.g. add a plant.',
    ],
    dont: ["Don't put more than two icon buttons in a bar.", "Don't use an icon nobody can name: add a text button."],
  },
  variants: [
    { name: 'Tinted (back)', render: () => <IconButton icon="chevron-left" label="Back" /> },
    {
      name: 'Tinted on a plant colour',
      render: () => (
        <div
          style={{ padding: 'var(--space-4)', background: 'var(--color-plant-sage)', borderRadius: 'var(--radius-lg)' }}
        >
          <IconButton icon="chevron-left" label="Back" />
        </div>
      ),
    },
    { name: 'Plain', render: () => <IconButton icon="search" label="Search" look="plain" /> },
    { name: 'Filled', render: () => <IconButton icon="plus" label="Add plant" look="filled" /> },
  ],
});
