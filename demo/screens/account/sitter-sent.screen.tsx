import { defineScreen } from '@uncool-pro/orbito-core';

import { ActionBar, Button, PhoneScreen, Skeleton, StateMark, Text } from '../../design-system';

export const meta = defineScreen({
  code: 'PR-06',
  title: 'Profile / Invite sent (placeholder)',
  back: 'profile',
  note: 'Placeholder: the success message is not written yet.',
});

export default function SitterSent() {
  return (
    <PhoneScreen
      bar={
        <ActionBar ground="none">
          <Button full to="profile">
            Back to profile
          </Button>
        </ActionBar>
      }
    >
      <div
        data-name="invite-sent"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
          padding: 'var(--space-8) var(--space-4) var(--space-6)',
        }}
      >
        <StateMark icon="check" tone="mint" />
        <Text variant="headline">Invite sent.</Text>
        <Skeleton lines={3} />
      </div>
    </PhoneScreen>
  );
}
