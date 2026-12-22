import { defineDocs } from '@uncool-pro/orbito-core';

import { Notice } from './Notice';

export default defineDocs({
  component: 'Notice',
  group: 'Feedback',
  description: 'A short message inside a screen: what happened or what is waiting, and what it means for the person.',
  guidelines: {
    do: ['Say what is true now and what happens next ("Saved on this phone. We send it when you are online.").'],
    dont: [
      "Don't stack notices: one per screen.",
      "Don't use danger for something the person does not need to act on.",
    ],
  },
  variants: [
    {
      name: 'Neutral',
      width: 358,
      render: () => (
        <Notice icon="clock" title="Waiting to sync">
          Watered today at 9:41 · saved on this phone
        </Notice>
      ),
    },
    {
      name: 'Danger',
      width: 358,
      render: () => (
        <Notice icon="wifi-off" title="Not saved yet" tone="danger">
          You are offline.
        </Notice>
      ),
    },
  ],
});
