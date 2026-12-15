import { defineScreen } from '@uncool-pro/orbito-core';

import { ActionBar, AppBar, Button, Notice, PhoneScreen, StateMark, Text } from '../../design-system';

export const meta = defineScreen({
  code: 'PL-05',
  title: 'Plants / Watering failed (offline)',
  back: 'plant-detail',
  requirements: ['REQ-03'],
  note: 'Negative path: the watering could not be saved because the phone is offline. Nothing is lost: the app retries.',
});

export default function PlantOffline() {
  return (
    <PhoneScreen
      top={<AppBar back title="Monstera" />}
      bar={
        <ActionBar ground="none">
          <Button variant="secondary" full back>
            Back to Monstera
          </Button>
          <Button icon="rotate-cw" full to="watered">
            Try again
          </Button>
        </ActionBar>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
          padding: 'var(--space-8) var(--space-4) var(--space-6)',
        }}
      >
        <StateMark icon="wifi-off" tone="danger" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <Text variant="headline">No connection.</Text>
          <Text tone="muted">
            We could not save the watering. It is kept on this phone and we send it as soon as you are online, or you
            can try again now.
          </Text>
        </div>
        <Notice icon="clock" title="Waiting to be saved">
          Monstera · watered today at 9:41
        </Notice>
      </div>
    </PhoneScreen>
  );
}
