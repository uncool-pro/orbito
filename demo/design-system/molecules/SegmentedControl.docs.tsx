import { defineDocs } from '@uncool-pro/orbito-core';

import { SegmentedControl } from './SegmentedControl';

export default defineDocs({
  component: 'SegmentedControl',
  group: 'Forms',
  description: 'One choice out of two to four short, named options, all visible at once. 44px high.',
  guidelines: {
    do: ['Use one or two words per option.', 'Preselect the most likely option.'],
    dont: ["Don't use it for more than four options: use a field that opens a picker."],
  },
  variants: [
    {
      name: 'Three options',
      width: 358,
      render: () => <SegmentedControl label="Light" options={['Shade', 'Indirect', 'Full sun']} value="Indirect" />,
    },
    {
      name: 'Two options',
      width: 358,
      render: () => <SegmentedControl label="Pot" options={['With drainage', 'Without']} value="With drainage" />,
    },
  ],
});
