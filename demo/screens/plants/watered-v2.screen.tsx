import { defineScreen } from '@uncool-pro/orbito-core';
import { DeviceScreen, Transition } from '@uncool-pro/orbito-runtime';

import { Button, Icon, Text } from '../../design-system';

export const meta = defineScreen({
  code: 'PL-03·A',
  title: 'Plants / Watered (with a care tip)',
  back: 'plant-detail',
  requirements: ['REQ-03'],
  note: 'Version for the care-notes change: the success screen ends with one care tip.',
});

export default function WateredV2() {
  return (
    <DeviceScreen background="var(--color-bg-glow), var(--color-bg)">
      <Transition to="plant-list" on="auto" after={4000} label="Back to the list after 4 s" />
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
            width: 120,
            height: 120,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '50%',
            background: 'var(--color-hero)',
            color: 'var(--color-primary-ink)',
            boxShadow: 'var(--shadow-raised)',
          }}
        >
          <Icon name="check" size={48} />
        </span>
        <Text variant="title">Monstera is happy</Text>
        <Text tone="muted">Next watering in 7 days. We will remind you on Tuesday morning.</Text>
        <Text variant="caption" tone="muted">
          Tip: wipe the leaves once a month so they can breathe.
        </Text>
        <Button full to="plant-list">
          Back to my plants
        </Button>
      </div>
    </DeviceScreen>
  );
}
