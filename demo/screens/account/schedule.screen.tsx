import { defineScreen } from '@uncool-pro/orbito-core';

import { AppBar, ListGroup, ListItem, PhoneScreen, PlantThumb, TabBar, WeekStrip } from '../../design-system';
import { plantById, tasks, week } from '../data';

export const meta = defineScreen({ code: 'SC-01', title: 'Schedule / Week', requirements: ['REQ-05'] });

export default function Schedule() {
  return (
    <PhoneScreen top={<AppBar large title="This week" />} bar={<TabBar current="schedule" />}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
          padding: '0 var(--space-4) var(--space-6)',
        }}
      >
        <WeekStrip days={week} today={1} />
        {tasks.map((d) => (
          <ListGroup key={d.day} title={d.day} aside={d.date}>
            {d.items.map((t) => {
              const plant = plantById(t.plant);

              return (
                <ListItem
                  key={t.title}
                  to="plant-detail"
                  title={t.title}
                  subtitle={t.detail}
                  leading={<PlantThumb look={plant.look} name={plant.name} />}
                />
              );
            })}
          </ListGroup>
        ))}
      </div>
    </PhoneScreen>
  );
}
