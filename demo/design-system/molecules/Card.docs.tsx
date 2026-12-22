import { defineDocs } from '@uncool-pro/orbito-core';

import { Button } from '../atoms/Button';
import { Text } from '../atoms/Text';
import { Card } from './Card';

export default defineDocs({
  component: 'Card',
  group: 'Lists and cards',
  description:
    'A white card on a web page, with a title and an optional action. The plant colours live inside it, not on it.',
  guidelines: {
    do: ['Give every card a title that says what it answers.', 'Use `flush` for tables, so rows run edge to edge.'],
    dont: ["Don't nest cards.", "Don't colour the card itself: colour belongs to the plants."],
  },
  variants: [
    {
      name: 'With title and action',
      width: 480,
      render: () => (
        <Card
          title="Needs care advice"
          subtitle="12 templates without an interval"
          action={
            <Button size="sm" variant="secondary">
              See all
            </Button>
          }
        >
          <Text>People who add these plants get no reminders yet.</Text>
        </Card>
      ),
    },
    {
      name: 'Without title',
      width: 480,
      render: () => (
        <Card>
          <Text>Changes apply to new plants only.</Text>
        </Card>
      ),
    },
  ],
});
