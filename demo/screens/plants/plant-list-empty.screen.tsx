import { defineScreen } from '@uncool-pro/orbito-core';

import { AppBar, Button, PhoneScreen, StateMark, TabBar, Text } from '../../design-system';

export const meta = defineScreen({
  code: 'PL-06',
  title: 'Plants / List (empty)',
  back: 'plant-list',
  note: 'The list before the first plant is added.',
});

export default function PlantListEmpty() {
  return (
    <PhoneScreen top={<AppBar large title="My plants" />} bar={<TabBar current="plants" />}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
          padding: 'var(--space-8) var(--space-4) var(--space-6)',
        }}
      >
        <StateMark icon="leaf" tone="sage" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <Text variant="headline">No plants yet.</Text>
          <Text tone="muted">Add the first one and we will remind you when it needs water.</Text>
        </div>
        <div style={{ display: 'flex' }}>
          <Button full icon="plus" to="add-plant">
            Add the first plant
          </Button>
        </div>
      </div>
    </PhoneScreen>
  );
}
