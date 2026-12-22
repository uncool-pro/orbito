import { defineDocs } from '@uncool-pro/orbito-core';

import { PlantStack } from './PlantStack';

const monstera = {
  name: 'Monstera',
  look: { colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 25%' },
} as const;
const snake = {
  name: 'Snake plant',
  look: { colour: 'lilac', photo: 'photos/snake-plant.jpg', focus: '50% 35%' },
} as const;
const fern = {
  name: "Bird's nest fern",
  look: { colour: 'mint', photo: 'photos/fern.jpg', focus: '50% 35%' },
} as const;

export default defineDocs({
  component: 'PlantStack',
  group: 'Plants',
  description: 'The plants of one room, as overlapping round thumbs: who lives there, in their own colours.',
  guidelines: {
    do: ['Use it as the leading visual of a room row.'],
    dont: ["Don't show more than four: say the count in the row's text instead."],
  },
  variants: [
    { name: 'One plant', render: () => <PlantStack plants={[monstera]} /> },
    { name: 'Three plants', render: () => <PlantStack plants={[monstera, snake, fern]} /> },
  ],
});
