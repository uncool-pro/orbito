import { defineScreen } from '@uncool-pro/orbito-core';
import { Transition } from '@uncool-pro/orbito-runtime';

import {
  ActionBar,
  AppBar,
  Button,
  ColourHero,
  Fact,
  IconTile,
  ListGroup,
  ListItem,
  Notice,
  PhoneScreen,
  Sheet,
  Text,
} from '../../design-system';
import { history, plantById } from '../data';

export const meta = defineScreen({
  code: 'PL-02',
  title: 'Plants / Detail',
  back: 'plant-list',
  requirements: ['REQ-03'],
});

const monstera = plantById('monstera');

export default function PlantDetail() {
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
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Fact icon="house" label="Room" value={monstera.room} />
          <Fact icon="sun" label="Light" value="Bright, indirect" />
        </div>
        <Notice icon="droplet" title="Water today">
          Last watered 8 days ago · every 7 days
        </Notice>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <Text variant="title">Care notes</Text>
          <Text tone="muted">
            Let the top 3 cm of soil dry out between waterings. Wipe the leaves once a month. Turn the pot a quarter
            every week so it grows evenly.
          </Text>
        </section>
        <ListGroup title="History" aside="Last 30 days">
          {history.map((h) => (
            <ListItem
              key={h.date}
              title={h.what}
              subtitle={`${h.date} · ${h.note}`}
              leading={<IconTile icon={h.what === 'Fed' ? 'leaf' : 'droplet'} colour="sage" />}
            />
          ))}
        </ListGroup>
      </Sheet>
    </PhoneScreen>
  );
}
