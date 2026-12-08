import { defineScreen } from '@uncool-pro/orbito-core';
import { DeviceScreen } from '@uncool-pro/orbito-runtime';

import { AppBar, Button, Icon, TabBar, Text } from '../../design-system';

export const meta = defineScreen({
  code: 'PL-06',
  title: 'Plants / List (empty)',
  back: 'plant-list',
  note: 'The list before the first plant is added.',
});

export default function PlantListEmpty() {
  return (
    <DeviceScreen
      background="var(--color-bg-glow), var(--color-bg)"
      top={<AppBar title="My plants" />}
      bottom={<TabBar current="plants" />}
    >
      <div
        style={{
          minHeight: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 'var(--space-4)',
          padding: 'var(--space-6)',
          textAlign: 'center',
        }}
      >
        <span
          style={{
            width: 96,
            height: 96,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '50%',
            background: 'var(--color-warning-soft)',
            color: 'var(--color-warning)',
          }}
        >
          <Icon name="leaf" size={48} />
        </span>
        <Text variant="title">No plants yet</Text>
        <Text tone="muted">Add the first one and we will remind you when it needs water.</Text>
        <Button full icon="plus" to="add-plant">
          Add the first plant
        </Button>
      </div>
    </DeviceScreen>
  );
}
