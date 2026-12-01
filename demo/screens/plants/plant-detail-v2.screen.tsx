import { defineScreen } from '@uncool-pro/orbito-core';

import { ActionBar, AppBar, Button, ColourHero, Fact, PhoneScreen, Sheet, Stat, Text } from '../../design-system';
import { plantById } from '../data';

export const meta = defineScreen({
  code: 'PL-02·A',
  title: 'Plants / Detail (after UX audit)',
  back: 'plant-list',
  requirements: ['REQ-03'],
  note: 'Version after the October UX audit: watering status moves to the top (finding #1), one primary action (finding #2).',
});

const monstera = plantById('monstera');

export default function PlantDetailV2() {
  return (
    <PhoneScreen
      ground="sage"
      sheet
      top={
        <AppBar
          back
          title={`${monstera.name} · ${monstera.room}`}
          actions={
            <Button size="sm" variant="tonal" icon="pencil" to="add-plant">
              Edit
            </Button>
          }
        />
      }
      bar={
        <ActionBar>
          <Button icon="droplet" full to="watered">
            Mark as watered
          </Button>
        </ActionBar>
      }
    >
      <ColourHero
        look={monstera.look}
        name={monstera.name}
        headline={
          <>
            Water
            <br />
            today.
          </>
        }
        height={452}
      >
        <Stat value="8 days" label="since the last watering" ground="bg" />
        <Stat value="Every 7" label="days is its rhythm" ground="bg" />
      </ColourHero>
      <Sheet>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Fact icon="house" label="Room" value={monstera.room} />
          <Fact icon="sun" label="Light" value="Bright, indirect" />
        </div>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <Text variant="title">Care notes</Text>
          <Text tone="muted">
            Let the top 3 cm of soil dry out between waterings. Wipe the leaves once a month. Turn the pot a quarter
            every week so it grows evenly.
          </Text>
        </section>
      </Sheet>
    </PhoneScreen>
  );
}
