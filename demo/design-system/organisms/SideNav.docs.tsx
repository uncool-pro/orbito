import { defineDocs } from '@uncool-pro/orbito-core';

import { SideNav } from './SideNav';

export default defineDocs({
  component: 'SideNav',
  group: 'Navigation',
  description:
    'The side navigation of the admin: wordmark, sections and who is signed in. The current section is white and not a link; sections not designed yet are shown but lead nowhere.',
  guidelines: {
    do: ['Show a count only where it asks for work (templates to fix).'],
    dont: ["Don't put page actions here: they belong in the page header."],
  },
  variants: [
    {
      name: 'Dashboard',
      width: 256,
      render: () => (
        <div style={{ height: 560 }}>
          <SideNav current="dashboard" attention="12" />
        </div>
      ),
    },
    {
      name: 'Catalogue',
      width: 256,
      render: () => (
        <div style={{ height: 560 }}>
          <SideNav current="catalogue" attention="12" />
        </div>
      ),
    },
  ],
});
