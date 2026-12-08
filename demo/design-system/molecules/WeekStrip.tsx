import { Text } from '../atoms/Text';

export type WeekDay = { name: string; date: number; tasks: number };

/**
 * The seven days of the week at a glance: day name, date, and one dot per care task. Today is filled with ink. Shows
 * the week, it does not navigate.
 */
export const WeekStrip = ({ days, today }: { days: WeekDay[]; today: number }) => (
  <div role="list" aria-label="This week" style={{ display: 'flex', gap: 'var(--space-1)' }}>
    {days.map((d) => {
      const isToday = d.date === today;

      return (
        <div
          key={d.date}
          role="listitem"
          aria-label={`${d.name} ${d.date}: ${d.tasks} tasks`}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--space-1)',
            padding: 'var(--space-2) 0',
            borderRadius: 'var(--radius-md)',
            background: isToday ? 'var(--color-ink)' : 'transparent',
          }}
        >
          <Text variant="caption" tone={isToday ? 'inverse' : 'muted'}>
            {d.name}
          </Text>
          <Text variant="heading" tone={isToday ? 'inverse' : 'default'}>
            {String(d.date)}
          </Text>
          <span style={{ display: 'flex', gap: 'var(--space-1)', height: 5 }}>
            {Array.from({ length: d.tasks }, (_, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: identical dots, the count is all they show
                key={i}
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 'var(--radius-pill)',
                  background: isToday ? 'var(--color-ink-inverse)' : 'var(--color-ink)',
                }}
              />
            ))}
          </span>
        </div>
      );
    })}
  </div>
);
