import { defineScreen } from '@uncool-pro/orbito-core';

import { AppBar, PhoneScreen, Skeleton } from '../../design-system';

export const meta = defineScreen({
  code: 'PR-04',
  title: 'Profile / Room (placeholder)',
  back: 'rooms',
  note: 'Placeholder: the room screen is not designed yet.',
});

export default function RoomDetail() {
  return (
    <PhoneScreen top={<AppBar title="Living room" back />}>
      <div
        data-name="room-placeholder"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          padding: 'var(--space-2) var(--space-4) var(--space-6)',
        }}
      >
        <Skeleton lines={3} tall />
        <Skeleton leading />
        <Skeleton leading />
        <Skeleton leading />
      </div>
    </PhoneScreen>
  );
}
