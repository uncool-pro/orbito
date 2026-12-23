import { defineDocs } from '@uncool-pro/orbito-core';

import { Badge } from '../atoms/Badge';
import { Text } from '../atoms/Text';
import { PlantThumb } from '../molecules/PlantThumb';
import { DataTable } from './DataTable';

const columns = [
  { key: 'plant', label: 'Plant', width: '2fr' },
  { key: 'water', label: 'Water every', width: '1fr' },
  { key: 'status', label: 'Care advice', width: '1fr', align: 'end' as const },
];

export default defineDocs({
  component: 'DataTable',
  group: 'Lists and cards',
  description:
    'A table of records on a web page. Column names on a quiet band, rows of at least 64px, body-size text: real data density without small print.',
  guidelines: {
    do: ['Lead each row with what identifies it (the plant, with its thumb).', 'Right-align numbers and statuses.'],
    dont: ["Don't shrink text below 13px to fit more columns: drop a column."],
  },
  variants: [
    {
      name: 'Plants',
      width: 640,
      render: () => (
        <DataTable
          columns={columns}
          rows={[
            {
              id: 'monstera',
              cells: {
                plant: (
                  <>
                    <PlantThumb
                      look={{ colour: 'sage', photo: 'photos/monstera-hands.jpg', focus: '50% 25%' }}
                      name="Monstera"
                      size={40}
                    />
                    <Text variant="heading">Monstera</Text>
                  </>
                ),
                water: <Text>7 days</Text>,
                status: <Badge tone="quiet">Complete</Badge>,
              },
            },
            {
              id: 'spider',
              cells: {
                plant: (
                  <>
                    <PlantThumb look={{ colour: 'butter' }} name="Spider plant" size={40} />
                    <Text variant="heading">Spider plant</Text>
                  </>
                ),
                water: <Text tone="muted">—</Text>,
                status: (
                  <Badge tone="danger" icon="circle-alert">
                    No interval
                  </Badge>
                ),
              },
            },
          ]}
        />
      ),
    },
    { name: 'Empty', width: 640, render: () => <DataTable columns={columns} rows={[]} /> },
  ],
});
