import { useLinkProps } from '@uncool-pro/orbito-runtime';
import type { LinkTarget } from '@uncool-pro/orbito-runtime';

import { Badge } from '../atoms/Badge';
import type { PlantLook } from '../atoms/plant';
import { colourOf } from '../atoms/plant';
import { PlantPhoto } from '../atoms/PlantPhoto';
import { Text } from '../atoms/Text';

type PlantTileProps = LinkTarget & {
  name: string;
  /** Where it lives. */
  room: string;
  look: PlantLook;
  /** What is due today ("Water today"): shown as the ink badge. */
  due?: string;
  /** When nothing is due: when the next care is ("in 4 days"). */
  next?: string;
};

/**
 * A plant in the grid of My plants: a block of its own colour with its name, room and what is next, and its photo at
 * the bottom (blended into the colour, or framed when its background is a room). The whole tile opens the plant.
 */
export const PlantTile = ({ name, room, look, due, next, ...link }: PlantTileProps) => {
  const linkProps = useLinkProps(link);
  const pressable = !!(link.to || link.back);
  const framed = look.fit === 'frame';

  return (
    <div
      role={pressable ? 'button' : undefined}
      tabIndex={pressable ? 0 : undefined}
      aria-label={pressable ? `${name}, ${room}, ${due ?? next ?? ''}` : undefined}
      style={{
        position: 'relative',
        height: 228,
        overflow: 'hidden',
        isolation: 'isolate',
        borderRadius: 'var(--radius-lg)',
        background: colourOf(look.colour),
        cursor: pressable ? 'pointer' : undefined,
      }}
      {...linkProps}
    >
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-half)',
          padding: 'var(--space-4) var(--space-4) 0',
        }}
      >
        <Text variant="heading" truncate>
          {name}
        </Text>
        <Text variant="label" tone="muted" truncate>
          {due ? room : `${room} · ${next}`}
        </Text>
        {due && (
          <span style={{ display: 'flex', marginTop: 'var(--space-2)' }}>
            <Badge icon="droplet">{due}</Badge>
          </span>
        )}
      </div>
      <div
        style={{
          position: 'absolute',
          left: framed ? 'var(--space-3)' : 0,
          right: framed ? 'var(--space-3)' : 0,
          bottom: framed ? 'var(--space-3)' : 0,
          height: framed ? '50%' : '60%',
        }}
      >
        <PlantPhoto look={look} alt={name} />
      </div>
    </div>
  );
};
