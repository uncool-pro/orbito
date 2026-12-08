import { definePage } from '@uncool-pro/orbito-core';

// The flows of one feature share screens (the list, the detail, the confirmation), so the flows diagram draws them as
// one feature: P1 is its main path, P2 and P3 leave it and come back, P4 is the error branch. The empty list is a state
// of the list: declared once, drawn under its step.
export default definePage({
  key: 'plants',
  name: 'Plants',
  flows: [
    {
      key: 'P1',
      name: 'Water a plant',
      path: 'happy',
      screens: ['plant-list', 'plant-detail', 'watered', 'plant-list-empty'],
      states: [{ screen: 'plant-list-empty', of: 'plant-list', kind: 'empty' }],
      versions: [
        {
          key: 'ux-audit',
          name: 'After UX audit',
          date: '2026-10-19',
          state: 'open',
          report: 'reviews/2026-10-ux-audit.md',
          screens: [{ id: 'plant-detail-v2', replaces: 'plant-detail', findings: [1, 2] }],
        },
        // a second change on the same detail screen, so the card shows A, B, C; it also changes the success screen alone
        {
          key: 'care-notes',
          name: 'Care notes first',
          date: '2026-11-24',
          state: 'open',
          screens: [
            { id: 'plant-detail-v3', replaces: 'plant-detail', note: 'The care notes come right under the photo.' },
            { id: 'watered-v2', replaces: 'watered', note: 'The success screen ends with one care tip.' },
          ],
        },
      ],
    },
    { key: 'P2', name: 'Add a plant', path: 'happy', screens: ['plant-list', 'add-plant', 'plant-list'] },
    {
      key: 'P3',
      name: 'Water from the weekly schedule',
      path: 'alternative',
      screens: ['schedule', 'plant-detail', 'watered'],
    },
    {
      key: 'P4',
      name: 'Watering fails offline',
      path: 'negative',
      screens: ['plant-detail', 'plant-offline', 'watered'],
    },
  ],
});
