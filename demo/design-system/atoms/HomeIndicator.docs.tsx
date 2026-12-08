import { defineDocs } from '@uncool-pro/orbito-core';

import { HomeIndicator } from './HomeIndicator';

export default defineDocs({
  component: 'HomeIndicator',
  description:
    'The bottom of a phone: a 34px strip with the home indicator bar. Nothing pressable goes into this strip.',
  guidelines: {
    do: ['Let bars (tab bar, action bar) end with it, so their content sits above it.'],
    dont: ["Don't add it by hand in a screen: the bars and the PhoneScreen template do."],
  },
  variants: [
    {
      name: 'On the ground',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-bg)' }}>
          <HomeIndicator />
        </div>
      ),
    },
    {
      name: 'On a plant colour',
      width: 390,
      render: () => (
        <div style={{ background: 'var(--color-plant-sage)' }}>
          <HomeIndicator />
        </div>
      ),
    },
  ],
});
