import { defineScreen } from '@uncool-pro/orbito-core';

import {
  ActionBar,
  AppBar,
  Button,
  IconTile,
  ListGroup,
  ListItem,
  PhoneScreen,
  Switch,
  Text,
} from '../../design-system';
import { reminders } from '../data';

export const meta = defineScreen({ code: 'PR-02', title: 'Profile / Set reminders', back: 'profile' });

export default function Reminders() {
  return (
    <PhoneScreen
      top={<AppBar title="Reminders" back />}
      bar={
        <ActionBar>
          <Button full icon="check" back>
            Save reminders
          </Button>
        </ActionBar>
      }
    >
      <div
        data-name="reminder-list"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
          padding: 'var(--space-2) var(--space-4) var(--space-6)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <Text variant="headline">Only when a plant needs you.</Text>
          <Text tone="muted">Leafy groups everything due on one day into one reminder, at the time you pick.</Text>
        </div>
        <ListGroup title="Remind me about">
          {reminders.map((r) => (
            <ListItem
              key={r.title}
              title={r.title}
              subtitle={r.when}
              leading={<IconTile icon={r.icon} />}
              trailing={<Switch on={r.on} label={r.title} />}
            />
          ))}
        </ListGroup>
        <ListGroup title="Quiet hours">
          <ListItem title="No reminders" subtitle="22:00 – 7:30" leading={<IconTile icon="clock" />} />
        </ListGroup>
      </div>
    </PhoneScreen>
  );
}
