import { defineScreen } from '@uncool-pro/orbito-core';
import { Transition } from '@uncool-pro/orbito-runtime';

import { ActionBar, AppBar, Button, ColourHero, Fact, Notice, PhoneScreen, Sheet, Text } from '../../design-system';
import { plantById } from '../data';

export const meta = defineScreen({
  code: 'PL-02·B',
  title: 'Plants / Detail (care notes first)',
  back: 'plant-list',
  requirements: ['REQ-03'],
  note: 'Version for the care-notes change: the care notes come right under the photo, the history goes away.',
});

const monstera = plantById('monstera');

export default function PlantDetailV3() {
  return (
    <PhoneScreen
      ground="sage"
      sheet
      top={<AppBar back />}
      bar={
        <ActionBar>
          <Button variant="secondary" icon="pencil" full to="add-plant">
            Edit
          </Button>
          <Button icon="droplet" full to="watered">
            Water now
          </Button>
        </ActionBar>
      }
    >
      <Transition to="plant-offline" on="error" label="Watering failed: no connection" />
      <ColourHero
        look={monstera.look}
        name={monstera.name}
        headline={monstera.name}
        sub={monstera.latin}
        height={400}
        crop={0.2}
      />
      <Sheet>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <Text variant="title">Care notes</Text>
          <Text tone="muted">
            Let the top 3 cm of soil dry out between waterings. Wipe the leaves once a month. Turn the pot a quarter
            every week so it grows evenly.
          </Text>
        </section>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Fact icon="house" label="Room" value={monstera.room} />
          <Fact icon="sun" label="Light" value="Bright, indirect" />
        </div>
        <Notice icon="droplet" title="Water today">
          Last watered 8 days ago · every 7 days
        </Notice>
      </Sheet>
    </PhoneScreen>
  );
}
