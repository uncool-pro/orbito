import { defineDocs } from '@uncool-pro/orbito-core';

import { ColourPicker } from './ColourPicker';

export default defineDocs({
  component: 'ColourPicker',
  group: 'Forms',
  description:
    "Picks a plant's own colour out of the six plant colours. The colour then follows the plant everywhere: its tile, its thumb, its screen.",
  guidelines: {
    do: ['Preselect a colour no other plant in the same room has.'],
    dont: ["Don't offer colours outside the six tokens."],
  },
  variants: [
    { name: 'Sage chosen', width: 358, render: () => <ColourPicker label="Colour" value="sage" /> },
    { name: 'Lilac chosen', width: 358, render: () => <ColourPicker label="Colour" value="lilac" /> },
  ],
});
