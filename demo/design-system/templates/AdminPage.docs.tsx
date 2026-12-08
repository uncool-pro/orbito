import { defineDocs } from '@uncool-pro/orbito-core';
import { FrameContext } from '@uncool-pro/orbito-runtime';

import { Text } from '../atoms/Text';
import { PageHeader } from '../organisms/PageHeader';
import { AdminPage } from './AdminPage';

export default defineDocs({
  component: 'AdminPage',
  description:
    'Every page of the Leafy admin: the side navigation in place on the left, the page content scrolling next to it, centred and at most 1120px wide.',
  guidelines: {
    do: ['Start the content with a PageHeader.'],
    dont: ["Don't put the side navigation in the content: it would scroll away."],
  },
  variants: [
    {
      name: 'Dashboard',
      width: 1040,
      render: () => (
        // the catalog lends its examples the phone's size: a web page needs a browser window of its own
        <FrameContext.Provider
          value={{ mode: 'catalog', viewport: { key: 'web', width: 1040, height: 520, kind: 'page' } }}
        >
          <AdminPage current="dashboard" attention="12">
            <PageHeader title="Good morning, Sam" subtitle="Tuesday, 1 December" />
            <Text tone="muted">Page content</Text>
          </AdminPage>
        </FrameContext.Provider>
      ),
    },
  ],
});
