import { defineScreen } from '@uncool-pro/orbito-core';

import {
  ActionBar,
  AppBar,
  Button,
  ColourPicker,
  Field,
  PhotoSlot,
  PhoneScreen,
  SegmentedControl,
  Text,
} from '../../design-system';

export const meta = defineScreen({
  code: 'PL-04',
  title: 'Plants / Add plant',
  back: 'plant-list',
  requirements: ['REQ-04'],
});

export default function AddPlant() {
  return (
    <PhoneScreen
      top={<AppBar title="Add plant" back />}
      bar={
        <ActionBar>
          <Button full to="plant-list">
            Save plant
          </Button>
        </ActionBar>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-5)',
          padding: 'var(--space-2) var(--space-4) var(--space-6)',
        }}
      >
        <PhotoSlot colour="sage" />
        <Field label="Name" placeholder="e.g. Monstera" focused />
        <Field label="Room" value="Living room" trailing="chevron-down" />
        <Field label="Water every" value="7 days" hint="We suggest 7 days for a Monstera." trailing="chevron-down" />
        <SegmentedControl label="Light" options={['Shade', 'Indirect', 'Full sun']} value="Indirect" />
        <ColourPicker label="Colour" value="sage" />
        <Text variant="label" tone="muted">
          You can change all of this later.
        </Text>
      </div>
    </PhoneScreen>
  );
}
