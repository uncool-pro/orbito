import { defineScreen } from '@uncool-pro/orbito-core';

import { AppBar, Avatar, IconTile, ListGroup, ListItem, PhoneScreen, Stat, TabBar, Text } from '../../design-system';
import { plants, rooms } from '../data';

export const meta = defineScreen({ code: 'PR-01', title: 'Profile / Overview' });

export default function Profile() {
  return (
    <PhoneScreen top={<AppBar large title="Profile" />} bar={<TabBar current="profile" />}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
          padding: 'var(--space-2) var(--space-4) var(--space-6)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
          <Avatar initials="AG" size={64} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-half)' }}>
            <Text variant="title">Alex Green</Text>
            <Text variant="label" tone="muted">
              Caring for plants since March
            </Text>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Stat value={String(plants.length)} label="plants" />
          <Stat value={String(rooms.length)} label="rooms" />
          <Stat value="96%" label="on time" />
        </div>
        <ListGroup>
          <ListItem
            title="Reminders"
            subtitle="Every morning at 8:00"
            leading={<IconTile icon="bell" />}
            to="reminders"
          />
          <ListItem
            title="Rooms"
            subtitle={`${rooms.length} rooms, ${plants.length} plants`}
            leading={<IconTile icon="house" />}
            to="rooms"
          />
          <ListItem
            title="Plant sitter"
            subtitle="Someone to water while you are away"
            leading={<IconTile icon="users" />}
            to="sitter-invite"
          />
          <ListItem
            title="Watering history"
            subtitle="This week and before"
            leading={<IconTile icon="calendar" />}
            to="schedule"
          />
        </ListGroup>
        <ListGroup title="Account">
          <ListItem title="Email" subtitle="alex.green@example.com" leading={<IconTile icon="mail" />} />
          <ListItem title="Help" subtitle="Questions and plant care guides" leading={<IconTile icon="circle-help" />} />
          <ListItem title="Sign out" leading={<IconTile icon="log-out" />} />
        </ListGroup>
      </div>
    </PhoneScreen>
  );
}
