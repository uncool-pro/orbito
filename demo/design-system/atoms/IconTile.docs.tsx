import { defineDocs } from '@uncool-pro/orbito-core';

import { IconTile } from './IconTile';

export default defineDocs({
  component: 'IconTile',
  description: 'An icon on a 40×40 rounded square: the leading visual of settings and profile rows.',
  guidelines: {
    do: ['Use the quiet ground for settings; a plant colour only when the row is about one plant.'],
    dont: ["Don't make it a button: the row around it is the target."],
  },
  variants: [
    { name: 'Quiet', render: () => <IconTile icon="bell" /> },
    { name: 'On a plant colour', render: () => <IconTile icon="droplets" colour="sky" /> },
  ],
});
