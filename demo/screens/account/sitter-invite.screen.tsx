import { defineScreen } from '@uncool-pro/orbito-core';

import { ActionBar, AppBar, Button, Field, PhoneScreen, Skeleton } from '../../design-system';

export const meta = defineScreen({
  code: 'PR-05',
  title: 'Profile / Invite a plant sitter (placeholder)',
  back: 'profile',
  note: 'Placeholder: only the main action is decided.',
});

export default function SitterInvite() {
  return (
    <PhoneScreen
      top={<AppBar title="Plant sitter" back />}
      bar={
        <ActionBar>
          <Button full icon="mail" to="sitter-sent">
            Send invite
          </Button>
        </ActionBar>
      }
    >
      <div
        data-name="sitter-form"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
          padding: 'var(--space-2) var(--space-4) var(--space-6)',
        }}
      >
        <Skeleton lines={3} />
        <Field label="Their email" placeholder="name@example.com" />
        <Skeleton leading />
        <Skeleton leading />
      </div>
    </PhoneScreen>
  );
}
