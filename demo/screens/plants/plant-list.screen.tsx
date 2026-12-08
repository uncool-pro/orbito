import { defineScreen } from '@uncool-pro/orbito-core';

import { AppBar, Icon, IconButton, PhoneScreen, PlantTile, TabBar, Text } from '../../design-system';
import { plants } from '../data';

export const meta = defineScreen({ code: 'PL-01', title: 'Plants / List', requirements: ['REQ-01', 'REQ-02'] });

const due = plants.filter((p) => p.due).length;

export default function PlantList() {
  return (
    <PhoneScreen
      top={
        <AppBar
          large
          title="My plants"
          actions={
            <>
              <IconButton icon="search" label="Search plants" />
              <IconButton icon="plus" label="Add plant" look="filled" to="add-plant" />
            </>
          }
        />
      }
      bar={<TabBar current="plants" />}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
          padding: '0 var(--space-4) var(--space-4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Icon name="droplet" size={18} />
          <Text variant="label">
            {due} plants need you today · {plants.length} in total
          </Text>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
          {plants.map((p) => (
            <PlantTile
              key={p.id}
              name={p.name}
              room={p.room}
              due={p.due}
              next={p.next}
              look={p.look}
              to="plant-detail"
            />
          ))}
        </div>
      </div>
    </PhoneScreen>
  );
}
