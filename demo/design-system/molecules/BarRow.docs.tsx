import { defineDocs } from '@uncool-pro/orbito-core';

import { BarRow } from './BarRow';
import { PlantThumb } from './PlantThumb';

export default defineDocs({
  component: 'BarRow',
  group: 'Lists and cards',
  description:
    'One line of a ranking: a plant, its number and a bar in its own colour against the largest value in the list.',
  guidelines: {
    do: ['Sort the rows from the largest value.', 'Write the number: the bar only helps compare.'],
    dont: ["Don't use it for fewer than three rows: a sentence says it better."],
  },
  variants: [
    {
      name: 'Largest',
      width: 420,
      render: () => (
        <BarRow
          leading={
            <PlantThumb
              look={{ colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 25%' }}
              name="Monstera"
              size={40}
            />
          }
          label="Monstera"
          detail="Monstera deliciosa"
          value="1 284"
          share={1}
          colour="sage"
        />
      ),
    },
    {
      name: 'Smaller share, no photo',
      width: 420,
      render: () => (
        <BarRow
          leading={<PlantThumb look={{ colour: 'butter' }} name="Spider plant" size={40} />}
          label="Spider plant"
          value="402"
          share={0.31}
          colour="butter"
        />
      ),
    },
  ],
});
