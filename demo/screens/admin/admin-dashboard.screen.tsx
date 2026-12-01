import { defineScreen } from '@uncool-pro/orbito-core';

import { AdminPage, Badge, BarRow, Button, Card, ListItem, PageHeader, PlantThumb, Stat } from '../../design-system';
import { catalogue, mostAdded } from '../data';

export const meta = defineScreen({
  code: 'AD-01',
  title: 'Admin / Dashboard',
  viewport: 'desktop',
  requirements: ['REQ-10'],
});

const template = (id: string) => catalogue.find((c) => c.id === id)!;
const missing = catalogue.filter((c) => !c.water);
const top = mostAdded[0]!.added;

export default function AdminDashboard() {
  return (
    <AdminPage current="dashboard" attention="12">
      <PageHeader
        title="Good morning, Sam"
        subtitle="Tuesday, 1 December · the catalogue serves 12 480 people this week"
        actions={
          <Button size="sm" icon="book-open" to="admin-catalog">
            Open plant catalogue
          </Button>
        }
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 'var(--space-4)' }}>
        <Stat value="12 480" label="Active users" trend="+3.2% this week" outlined />
        <Stat value="58 213" label="Plants tracked" trend="+1 904 this week" outlined />
        <Stat value="9 732" label="Reminders sent today" outlined />
        <Stat value="12" label="Templates without an interval" outlined />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)', gap: 'var(--space-4)' }}>
        <Card title="Most added this week" subtitle="New plants, by catalogue template">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {mostAdded.map((m) => {
              const t = template(m.id);

              return (
                <BarRow
                  key={m.id}
                  leading={<PlantThumb look={t.look} name={t.name} size={40} />}
                  label={t.name}
                  detail={t.latin}
                  value={m.added.toLocaleString('en-GB').replace(',', ' ')}
                  share={m.added / top}
                  colour={t.look.colour}
                />
              );
            })}
          </div>
        </Card>
        <Card
          title="No watering interval"
          subtitle="People who add these get no reminders yet"
          action={
            <Button size="sm" variant="secondary" to="admin-catalog">
              Fix in catalogue
            </Button>
          }
          flush
        >
          <div style={{ display: 'flex', flexDirection: 'column', padding: '0 var(--space-2) var(--space-3)' }}>
            {missing.map((c) => (
              <ListItem
                key={c.id}
                title={c.name}
                subtitle={`${c.owners} owners`}
                leading={<PlantThumb look={c.look} name={c.name} size={40} />}
                trailing={
                  <Badge tone="danger" icon="circle-alert">
                    No interval
                  </Badge>
                }
              />
            ))}
          </div>
        </Card>
      </div>
    </AdminPage>
  );
}
