import { defineDocs } from '@uncool-pro/orbito-core';

import { PhotoSlot } from './PhotoSlot';

export default defineDocs({
  component: 'PhotoSlot',
  group: 'Plants',
  description:
    "The place for a new plant's photo before there is one: a block in the plant's colour, a camera and one line on what makes a good photo.",
  guidelines: {
    do: ['Follow the colour picked further down the form, so people see where the colour goes.'],
    dont: ["Don't make the photo required: a plant without one shows its leaf on its colour."],
  },
  variants: [
    { name: 'Sage', width: 358, render: () => <PhotoSlot colour="sage" /> },
    { name: 'Butter', width: 358, render: () => <PhotoSlot colour="butter" /> },
  ],
});
