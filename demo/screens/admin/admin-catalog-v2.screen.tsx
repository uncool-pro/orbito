import { defineScreen } from '@uncool-pro/orbito-core';

import {
  AdminPage,
  Badge,
  Button,
  Card,
  DataTable,
  PageHeader,
  PlantThumb,
  SegmentedControl,
  Text,
} from '../../design-system';
import type { Column } from '../../design-system';
import { catalogue } from '../data';

export const meta = defineScreen({
  code: 'AD-02·A',
  title: 'Admin / Plant catalogue (denser)',
  viewport: 'desktop',
  back: 'admin-dashboard',
  requirements: ['REQ-11'],
  note: 'Version for the denser-catalogue change: the list is cut to the first six templates, with a note on how many there are.',
});

const columns: Column[] = [
  { key: 'plant', label: 'Plant', width: 'minmax(0, 2.4fr)' },
  { key: 'water', label: 'Water every', width: 'minmax(0, 1fr)' },
  { key: 'light', label: 'Light', width: 'minmax(0, 1.3fr)' },
  { key: 'owners', label: 'Owners', width: 'minmax(0, 0.8fr)', align: 'end' },
  { key: 'updated', label: 'Updated', width: 'minmax(0, 0.8fr)', align: 'end' },
  { key: 'status', label: 'Care advice', width: 'minmax(0, 1.2fr)', align: 'end' },
];

const byOwners = [...catalogue].sort((a, b) => Number(b.owners.replace(' ', '')) - Number(a.owners.replace(' ', '')));

const rows = byOwners.slice(0, 6).map((c) => ({
  id: c.id,
  cells: {
    plant: (
      <>
        <PlantThumb look={c.look} name={c.name} size={40} />
        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <Text variant="heading" truncate>
            {c.name}
          </Text>
          <Text variant="label" tone="muted" truncate>
            {c.latin}
          </Text>
        </span>
      </>
    ),
    water: c.water ? <Text>{c.water}</Text> : <Text tone="danger">Not set</Text>,
    light: <Text>{c.light}</Text>,
    owners: <Text>{c.owners}</Text>,
    updated: <Text tone="muted">{c.updated}</Text>,
    status: c.water ? (
      <Badge tone="quiet" icon="check">
        Complete
      </Badge>
    ) : (
      <Badge tone="danger" icon="circle-alert">
        No interval
      </Badge>
    ),
  },
}));

export default function AdminCatalogV2() {
  return (
    <AdminPage current="catalogue" attention="12">
      <PageHeader
        back={
          <Button size="sm" variant="ghost" icon="chevron-left" back>
            Dashboard
          </Button>
        }
        title="Plant catalogue"
        subtitle="Care templates used when someone adds a plant. A change applies to new reminders only."
        actions={
          <>
            <Button size="sm" variant="secondary" icon="search">
              Search
            </Button>
            <Button size="sm" icon="plus">
              New template
            </Button>
          </>
        }
      />
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--space-6)' }}>
        <div style={{ width: 460 }}>
          <SegmentedControl label="Show" options={['All 24', 'No interval 12', 'Changed this week']} value="All 24" />
        </div>
        <Text variant="label" tone="muted">
          Showing 6 of 24 templates · sorted by owners
        </Text>
      </div>
      <Card flush>
        <DataTable columns={columns} rows={rows} />
      </Card>
    </AdminPage>
  );
}
