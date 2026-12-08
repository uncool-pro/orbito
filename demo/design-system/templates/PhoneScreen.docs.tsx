import { defineDocs } from '@uncool-pro/orbito-core';

import { Button } from '../atoms/Button';
import { Text } from '../atoms/Text';
import { ActionBar } from '../organisms/ActionBar';
import { AppBar } from '../organisms/AppBar';
import { TabBar } from '../organisms/TabBar';
import { PhoneScreen } from './PhoneScreen';

export default defineDocs({
  component: 'PhoneScreen',
  description:
    "Every phone screen of Leafy: Orbito's device frame (status bar, scrolling content) plus the ground, the app bar on top and the bar at the bottom with the home indicator. Content runs under the bar.",
  guidelines: {
    do: [
      "Use the bg ground everywhere except on one plant's own screens, which take its colour.",
      'Pass a TabBar on the three root screens, an ActionBar on task screens.',
    ],
    dont: ["Don't add your own status bar or home indicator: the frame and the bars draw them."],
  },
  variants: [
    {
      name: 'Tab root',
      width: 390,
      render: () => (
        <PhoneScreen top={<AppBar large title="This week" />} bar={<TabBar current="schedule" />}>
          <div style={{ padding: 'var(--space-4)' }}>
            <Text tone="muted">Content scrolls under the tab bar.</Text>
          </div>
        </PhoneScreen>
      ),
    },
    {
      name: "A plant's screen with an action",
      width: 390,
      render: () => (
        <PhoneScreen
          ground="sage"
          top={<AppBar back />}
          bar={
            <ActionBar ground="none">
              <Button full icon="droplet">
                Mark as watered
              </Button>
            </ActionBar>
          }
        >
          <div style={{ padding: 'var(--space-4)' }}>
            <Text variant="display">Water today.</Text>
          </div>
        </PhoneScreen>
      ),
    },
  ],
});
