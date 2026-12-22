import { defineDocs } from '@uncool-pro/orbito-core';

import { Switch } from './Switch';

export default defineDocs({
  component: 'Switch',
  group: 'Forms',
  description: 'Turns one setting on or off, at once (no save needed for that one setting). 51×31, ink when on.',
  guidelines: {
    do: ['Put it at the end of a list row whose title says what it turns on.'],
    dont: ["Don't use it for a choice between two named options: use a segmented control."],
  },
  variants: [
    { name: 'On', render: () => <Switch on label="Watering reminders" /> },
    { name: 'Off', render: () => <Switch on={false} label="Weekly check" /> },
  ],
});
