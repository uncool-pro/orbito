import { defineDocs } from '@uncool-pro/orbito-core';

import { PlantTile } from './PlantTile';

export default defineDocs({
  component: 'PlantTile',
  group: 'Plants',
  description:
    'A plant in the My plants grid: a block of its own colour, its name and room, what is due, and its photo at the bottom. Two tiles per row on a phone; the whole tile opens the plant.',
  guidelines: {
    do: [
      'Put plants that need care today first: their ink badge is the first thing people look for.',
      'Give neighbouring tiles different colours.',
    ],
    dont: [
      "Don't add buttons inside a tile: the tile itself is the link.",
      "Don't show a badge for something that is not due today: say when it is next, in the meta line.",
    ],
  },
  variants: [
    {
      name: 'Due today (blended photo)',
      width: 175,
      render: () => (
        <PlantTile
          name="Monstera"
          room="Living room"
          due="Water today"
          look={{ colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 22%' }}
          to="plant-detail"
        />
      ),
    },
    {
      name: 'Next in a few days',
      width: 175,
      render: () => (
        <PlantTile
          name="Snake plant"
          room="Living room"
          next="in 9 days"
          look={{ colour: 'lilac', photo: 'photos/snake-plant.jpg', focus: '50% 40%' }}
          to="plant-detail"
        />
      ),
    },
    {
      name: 'Framed photo',
      width: 175,
      render: () => (
        <PlantTile
          name="Ficus lyrata"
          room="Bedroom"
          next="in 2 days"
          look={{ colour: 'clay', photo: 'photos/fiddle-leaf.jpg', fit: 'frame', focus: '25% 12%' }}
          to="plant-detail"
        />
      ),
    },
    {
      name: 'Long name',
      width: 175,
      render: () => (
        <PlantTile
          name="Bird's nest fern"
          room="Bathroom"
          next="tomorrow"
          look={{ colour: 'mint', photo: 'photos/fern.jpg', focus: '50% 30%' }}
        />
      ),
    },
  ],
});
