import { defineDocs } from '@uncool-pro/orbito-core';

import { IconTile } from '../atoms/IconTile';
import { Switch } from '../atoms/Switch';
import { ListItem } from '../molecules/ListItem';
import { ListGroup } from './ListGroup';

export default defineDocs({
  component: 'ListGroup',
  group: 'Lists and cards',
  description:
    'Rows that belong together, on one white card with inset hairlines between them and a small title above.',
  guidelines: {
    do: [
      'Group by what people look for: a day, a kind of setting.',
      'Keep the title short; put a count or a date in `aside`.',
    ],
    dont: ["Don't put one row in a group just for the card: use it for two or more."],
  },
  variants: [
    {
      name: 'With title and aside',
      width: 358,
      render: () => (
        <div style={{ padding: 'var(--space-4)', background: 'var(--color-bg)' }}>
          <ListGroup title="Today" aside="Tue 1 Dec">
            <ListItem
              title="Water Monstera"
              subtitle="Living room"
              leading={<IconTile icon="droplet" colour="sage" />}
              to="plant-detail"
            />
            <ListItem
              title="Mist Calathea"
              subtitle="Bathroom"
              leading={<IconTile icon="droplets" colour="sky" />}
              to="plant-detail"
            />
          </ListGroup>
        </div>
      ),
    },
    {
      name: 'Settings, no title',
      width: 358,
      render: () => (
        <div style={{ padding: 'var(--space-4)', background: 'var(--color-bg)' }}>
          <ListGroup>
            <ListItem
              title="Watering"
              subtitle="Every morning at 8:00"
              leading={<IconTile icon="droplet" />}
              trailing={<Switch on label="Watering" />}
            />
            <ListItem
              title="Weekly check"
              subtitle="Saturdays at 10:00"
              leading={<IconTile icon="sun" />}
              trailing={<Switch on={false} label="Weekly check" />}
            />
          </ListGroup>
        </div>
      ),
    },
  ],
});
