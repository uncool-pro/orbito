import type { ReactNode } from 'react';
import { defineDocs } from '@uncool-pro/orbito-core';

import { Badge } from '../atoms/Badge';
import { IconTile } from '../atoms/IconTile';
import { Switch } from '../atoms/Switch';
import { ListItem } from './ListItem';
import { PlantThumb } from './PlantThumb';

const Surface = ({ children }: { children: ReactNode }) => (
  <div style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-lg)' }}>{children}</div>
);

export default defineDocs({
  component: 'ListItem',
  group: 'Lists and cards',
  description:
    'A row of a list: leading visual, a name, an optional line under it and something at the end. At least 64px high; when it opens a screen, the whole row is the target and ends with a chevron.',
  guidelines: {
    do: [
      'Keep the name to one line; details go in the line under it.',
      'Use the same kind of leading visual within one list.',
      'Put rows in a ListGroup: it gives them their ground and dividers.',
    ],
    dont: ["Don't put buttons inside a row that is itself a link."],
  },
  variants: [
    {
      name: 'Opens a screen (plant)',
      width: 358,
      render: () => (
        <Surface>
          <ListItem
            title="Water Monstera"
            subtitle="Living room · 300 ml"
            leading={
              <PlantThumb
                look={{ colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 25%' }}
                name="Monstera"
              />
            }
            to="plant-detail"
          />
        </Surface>
      ),
    },
    {
      name: 'Opens a screen (setting)',
      width: 358,
      render: () => (
        <Surface>
          <ListItem
            title="Reminders"
            subtitle="Every morning at 8:00"
            leading={<IconTile icon="bell" />}
            to="reminders"
          />
        </Surface>
      ),
    },
    {
      name: 'With a switch',
      width: 358,
      render: () => (
        <Surface>
          <ListItem
            title="Misting"
            subtitle="Tuesdays and Fridays"
            leading={<IconTile icon="droplets" />}
            trailing={<Switch on label="Misting" />}
          />
        </Surface>
      ),
    },
    {
      name: 'With a badge, title only',
      width: 358,
      render: () => (
        <Surface>
          <ListItem title="Water Calathea" leading={<IconTile icon="droplet" />} trailing={<Badge>Today</Badge>} />
        </Surface>
      ),
    },
  ],
});
