import { defineDocs } from '@uncool-pro/orbito-core';

import { TabBar } from './TabBar';

export default defineDocs({
  component: 'TabBar',
  group: 'Navigation',
  description:
    'The three sections of the app, at the bottom of the tab root screens: translucent, so the list visibly scrolls under it, with the home indicator below. The current tab is ink and is not a link.',
  guidelines: {
    do: [
      'Show it only on the three root screens.',
      'Let the content run under it, so a cut-off row says "there is more".',
    ],
    dont: ["Don't add a fourth tab without revisiting the information architecture."],
  },
  variants: [
    { name: 'Plants', width: 390, render: () => <TabBar current="plants" /> },
    { name: 'Schedule', width: 390, render: () => <TabBar current="schedule" /> },
    { name: 'Profile', width: 390, render: () => <TabBar current="profile" /> },
  ],
});
