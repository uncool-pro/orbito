import { defineDocs } from '@uncool-pro/orbito-core';

import { Button } from '../atoms/Button';
import { IconButton } from '../atoms/IconButton';
import { AppBar } from './AppBar';

export default defineDocs({
  component: 'AppBar',
  group: 'Navigation',
  description:
    'The top of a phone screen, under the status bar. Tab roots: a big headline and their actions. Nested screens: a 44×44 back button, a centred title, at most one action.',
  guidelines: {
    do: [
      'Show back on every screen that is not a tab root.',
      'Keep the creating action (add a plant) in the bar of the list it adds to.',
    ],
    dont: [
      "Don't repeat the tab name as the title of a nested screen.",
      "Don't use a bare chevron as back: use the button.",
    ],
  },
  variants: [
    {
      name: 'Tab root with actions',
      width: 390,
      render: () => (
        <AppBar
          large
          title="My plants"
          actions={
            <>
              <IconButton icon="search" label="Search" />
              <IconButton icon="plus" label="Add plant" look="filled" to="add-plant" />
            </>
          }
        />
      ),
    },
    { name: 'Nested', width: 390, render: () => <AppBar title="Reminders" back /> },
    {
      name: 'Nested with action',
      width: 390,
      render: () => <AppBar title="Rooms" back actions={<IconButton icon="plus" label="Add a room" />} />,
    },
    {
      name: 'On a plant colour',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-plant-sage)' }}>
          <AppBar
            back
            actions={
              <Button size="sm" variant="tonal" icon="pencil" to="add-plant">
                Edit
              </Button>
            }
          />
        </div>
      ),
    },
  ],
});
