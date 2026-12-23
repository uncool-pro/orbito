import { defineDocs } from '@uncool-pro/orbito-core';

import { PlantThumb } from './PlantThumb';

export default defineDocs({
  component: 'PlantThumb',
  group: 'Plants',
  description:
    'A plant at a glance: its own colour with its photo, for rows, tables and stacks. The colour is the plant, so the same plant has the same thumb everywhere.',
  guidelines: {
    do: ['Use 48 in list rows, 40 in tables, 32 round in stacks.', 'Always pass the plant name (the alt text).'],
    dont: ["Don't use a thumb to show a status: use a badge."],
  },
  variants: [
    {
      name: 'Blended photo (48)',
      render: () => (
        <PlantThumb look={{ colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 25%' }} name="Monstera" />
      ),
    },
    {
      name: 'Framed photo (48)',
      render: () => (
        <PlantThumb
          look={{ colour: 'clay', photo: 'photos/fiddle-leaf.jpg', fit: 'frame', focus: '25% 15%' }}
          name="Ficus lyrata"
        />
      ),
    },
    { name: 'No photo yet', render: () => <PlantThumb look={{ colour: 'butter' }} name="Spider plant" /> },
    {
      name: 'Sizes 32 · 40 · 56',
      render: () => (
        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'end' }}>
          <PlantThumb size={32} look={{ colour: 'lilac', photo: 'photos/zz-plant.jpg', focus: '50% 20%' }} name="ZZ" />
          <PlantThumb size={40} look={{ colour: 'lilac', photo: 'photos/zz-plant.jpg', focus: '50% 20%' }} name="ZZ" />
          <PlantThumb size={56} look={{ colour: 'lilac', photo: 'photos/zz-plant.jpg', focus: '50% 20%' }} name="ZZ" />
        </div>
      ),
    },
    {
      name: 'Round (stacks)',
      render: () => (
        <PlantThumb
          round
          size={32}
          look={{ colour: 'mint', photo: 'photos/fern.jpg', focus: '50% 30%' }}
          name="Bird's nest fern"
        />
      ),
    },
  ],
});
