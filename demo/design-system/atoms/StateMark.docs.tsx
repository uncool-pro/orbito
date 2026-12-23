import { defineDocs } from '@uncool-pro/orbito-core';

import { StateMark } from './StateMark';

export default defineDocs({
  component: 'StateMark',
  group: 'Feedback',
  description: 'The big mark at the top of a state screen: an icon in a 72px circle. Danger when something failed.',
  guidelines: {
    do: ['Pair it with a headline that says the state in two or three words.'],
    dont: ["Don't use it as decoration on ordinary screens."],
  },
  variants: [
    { name: 'Failed', render: () => <StateMark icon="wifi-off" /> },
    { name: 'Done, in a plant colour', render: () => <StateMark icon="check" tone="mint" /> },
  ],
});
