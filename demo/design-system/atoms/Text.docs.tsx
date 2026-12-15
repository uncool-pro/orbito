import { defineDocs } from '@uncool-pro/orbito-core';

import { Text } from './Text';

export default defineDocs({
  component: 'Text',
  description:
    'All text in Leafy, in Bricolage Grotesque. Each variant is one type token: heavy and tight for statements and numbers, regular for reading. The tone picks one of the text colours.',
  guidelines: {
    do: [
      'One display or headline per screen: the thing the screen says.',
      'Use number when the number is the point ("8 days"), always with a label under it.',
      'Use the muted tone for meta (room, date), not a smaller size.',
    ],
    dont: [
      "Don't set sizes, weights or colours by hand: add a variant or a tone instead.",
      "Don't write sentences in caption: it is for tab labels and day names.",
    ],
  },
  variants: [
    { name: 'Display', width: 320, render: () => <Text variant="display">Water today.</Text> },
    { name: 'Headline', render: () => <Text variant="headline">My plants</Text> },
    { name: 'Number', render: () => <Text variant="number">8 days</Text> },
    { name: 'Title', render: () => <Text variant="title">Care notes</Text> },
    { name: 'Heading', render: () => <Text variant="heading">Monstera</Text> },
    { name: 'Button', render: () => <Text variant="button">Mark as watered</Text> },
    {
      name: 'Body',
      width: 320,
      render: () => <Text>Let the top 3 cm of soil dry out between waterings. Wipe the leaves once a month.</Text>,
    },
    {
      name: 'Label, muted',
      render: () => (
        <Text variant="label" tone="muted">
          Living room · in 4 days
        </Text>
      ),
    },
    { name: 'Caption', render: () => <Text variant="caption">Schedule</Text> },
    {
      name: 'Danger tone',
      render: () => (
        <Text variant="label" tone="danger">
          Give the plant a name
        </Text>
      ),
    },
    {
      name: 'Truncated',
      width: 140,
      render: () => (
        <Text variant="heading" truncate>
          Bird's nest fern
        </Text>
      ),
    },
  ],
});
