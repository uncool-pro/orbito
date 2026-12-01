import { defineDocs } from '@uncool-pro/orbito-core';

import { Field } from './Field';

export default defineDocs({
  component: 'Field',
  description:
    'A labelled text field, 52px high, white with a visible edge. In mockups it shows a value or a placeholder and its state: focused, with a hint, with an error.',
  guidelines: {
    do: [
      'Label every field above it.',
      'Prefill a sensible default and say where it comes from in the hint.',
      'Say what is wrong in the error, in words a plant owner uses.',
    ],
    dont: ["Don't use the placeholder as the label.", "Don't show a hint and an error at once."],
  },
  variants: [
    { name: 'Empty', width: 358, render: () => <Field label="Name" placeholder="e.g. Monstera" /> },
    { name: 'Focused', width: 358, render: () => <Field label="Name" value="Monstera" focused /> },
    {
      name: 'Opens a picker',
      width: 358,
      render: () => <Field label="Room" value="Living room" trailing="chevron-down" />,
    },
    {
      name: 'With hint',
      width: 358,
      render: () => <Field label="Water every" value="7 days" hint="We suggest 7 days for a Monstera." />,
    },
    {
      name: 'Error',
      width: 358,
      render: () => <Field label="Name" placeholder="e.g. Monstera" error="Give the plant a name to save it." />,
    },
  ],
});
