import { defineDocs } from '@uncool-pro/orbito-core';

import { Button } from '../atoms/Button';
import { PageHeader } from './PageHeader';

export default defineDocs({
  component: 'PageHeader',
  group: 'Navigation',
  description:
    'The head of a web page: an optional way back, the title in headline type, a line under it and the actions.',
  guidelines: {
    do: [
      'Say in the line under the title what the page is for or what changed.',
      'Keep at most two actions; one primary.',
    ],
    dont: ["Don't repeat the side navigation label as the only title text when a better one exists."],
  },
  variants: [
    {
      name: 'With actions',
      width: 900,
      render: () => (
        <PageHeader
          title="Good morning, Sam"
          subtitle="Tuesday, 1 December"
          actions={
            <Button size="sm" icon="book-open" to="admin-catalog">
              Open plant catalogue
            </Button>
          }
        />
      ),
    },
    {
      name: 'With a way back',
      width: 900,
      render: () => (
        <PageHeader
          title="Plant catalogue"
          subtitle="Care templates used when someone adds a plant."
          back={
            <Button size="sm" variant="ghost" icon="chevron-left" back>
              Dashboard
            </Button>
          }
        />
      ),
    },
  ],
});
