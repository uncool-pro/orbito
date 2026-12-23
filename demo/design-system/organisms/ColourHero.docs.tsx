import { defineDocs } from '@uncool-pro/orbito-core';

import { Stat } from '../molecules/Stat';
import { ColourHero } from './ColourHero';

const monstera = { colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 30%' } as const;

export default defineDocs({
  component: 'ColourHero',
  group: 'Plants',
  description:
    "The top of a plant's own screen, on its colour: one statement in display type and the plant's photo rising from the bottom. Stats can sit over its bottom edge.",
  guidelines: {
    do: [
      'Say the one thing people came for: "Water today." beats the plant\'s name.',
      "Give the screen's ground the same plant colour, so the status bar sits on it.",
    ],
    dont: ["Don't put more than two stats over it.", "Don't use it for anything that is not one plant."],
  },
  variants: [
    {
      name: 'Statement with stats',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-plant-sage)' }}>
          <ColourHero
            look={monstera}
            name="Monstera"
            headline={
              <>
                Water
                <br />
                today.
              </>
            }
            height={440}
          >
            <Stat value="8 days" label="since the last watering" ground="bg" />
            <Stat value="Every 7" label="days is its rhythm" ground="veil" />
          </ColourHero>
        </div>
      ),
    },
    {
      name: 'Name with a line under it',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-plant-sage)' }}>
          <ColourHero look={monstera} name="Monstera" headline="Monstera" sub="Monstera deliciosa" height={300} />
        </div>
      ),
    },
    {
      name: 'Framed photo',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-plant-clay)' }}>
          <ColourHero
            look={{ colour: 'clay', photo: 'photos/fiddle-leaf.jpg', fit: 'frame', focus: '25% 12%' }}
            name="Ficus lyrata"
            headline="Ficus lyrata"
            sub="Bedroom"
            height={300}
          />
        </div>
      ),
    },
  ],
});
