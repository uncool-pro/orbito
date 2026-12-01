import { defineScreen } from '@uncool-pro/orbito-core';

import { AppBar, IconButton, ListGroup, ListItem, PhoneScreen, PlantStack, Text } from '../../design-system';
import { plantById, plants, rooms } from '../data';

export const meta = defineScreen({ code: 'PR-03', title: 'Profile / Rooms', back: 'profile' });

export default function Rooms() {
  return (
    <PhoneScreen top={<AppBar title="Rooms" back actions={<IconButton icon="plus" label="Add a room" />} />}>
      <div
        data-name="room-list"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
          padding: 'var(--space-2) var(--space-4) var(--space-6)',
        }}
      >
        <Text tone="muted">
          {plants.length} plants in {rooms.length} rooms. A room tells Leafy how much light the plants get.
        </Text>
        <ListGroup>
          {rooms.map((r) => (
            <ListItem
              key={r.name}
              to="room-detail"
              title={r.name}
              subtitle={`${r.plants.length} ${r.plants.length === 1 ? 'plant' : 'plants'} · ${r.light}`}
              leading={<PlantStack slots={2} plants={r.plants.map((id) => plantById(id))} />}
            />
          ))}
        </ListGroup>
      </div>
    </PhoneScreen>
  );
}
