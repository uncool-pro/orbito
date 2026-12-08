import { defineDocs } from '@uncool-pro/orbito-core';

import { Avatar } from './Avatar';

export default defineDocs({
  component: 'Avatar',
  description:
    'A person shown by initials on one of the plant colours: the owner on the profile, the editor in the admin.',
  guidelines: {
    do: ['Always put the name next to it: the initials alone do not say who it is.'],
    dont: ["Don't use a real person's photo in the mockups."],
  },
  variants: [
    { name: 'Small (40)', render: () => <Avatar initials="SL" colour="lilac" /> },
    { name: 'Large (64)', render: () => <Avatar initials="AG" size={64} /> },
  ],
});
