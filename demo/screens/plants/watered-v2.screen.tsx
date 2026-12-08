import { defineScreen } from '@uncool-pro/orbito-core';
import { Transition } from '@uncool-pro/orbito-runtime';

import { ActionBar, Button, ColourHero, Notice, PhoneScreen, Stat } from '../../design-system';
import { plantById } from '../data';

export const meta = defineScreen({
  code: 'PL-03·A',
  title: 'Plants / Watered (with a care tip)',
  back: 'plant-detail',
  requirements: ['REQ-03'],
  note: 'Version for the care-notes change: the success screen ends with one care tip.',
});

const monstera = plantById('monstera');

export default function WateredV2() {
  return (
    <PhoneScreen
      ground="sage"
      bar={
        <ActionBar ground="none">
          <Button full to="plant-list">
            Back to my plants
          </Button>
        </ActionBar>
      }
    >
      <Transition to="plant-list" on="auto" after={4000} label="Back to the list after 4 s" />
      <ColourHero
        look={monstera.look}
        name={monstera.name}
        headline={
          <>
            Monstera
            <br />
            is happy.
          </>
        }
        sub="Watered today at 9:41"
        height="screen"
        crop={0.25}
        under={<Stat value="7 days" label="until the next watering, Tue 8 Dec" ground="veil" />}
      >
        <Notice icon="leaf" title="Care tip">
          Wipe the leaves once a month so they can breathe.
        </Notice>
      </ColourHero>
    </PhoneScreen>
  );
}
