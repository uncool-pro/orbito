import { definePage } from '@uncool-pro/orbito-core';

export default definePage({
  key: 'admin',
  name: 'Admin (web)',
  flows: [
    {
      key: 'W1',
      name: 'Manage the catalogue',
      screens: ['admin-dashboard', 'admin-catalog'],
      // a change on a web screen: Compare opens it one over the other, at full width
      versions: [
        {
          key: 'dense-catalogue',
          name: 'Denser catalogue',
          date: '2026-11-26',
          state: 'open',
          screens: [
            { id: 'admin-catalog-v2', replaces: 'admin-catalog', note: 'The list is cut to the first six templates.' },
          ],
        },
      ],
    },
  ],
});
