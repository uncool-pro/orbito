import type { ReactNode } from 'react';
import { DeviceScreen } from '@uncool-pro/orbito-runtime';

import { HomeIndicator } from '../atoms/HomeIndicator';
import type { PlantColour } from '../atoms/plant';
import { colourOf } from '../atoms/plant';

/**
 * Every phone screen of Leafy. Orbito's DeviceScreen draws the status bar (time, signal, Wi-Fi, battery) and scrolls
 * the content; this adds the rest of the phone: the ground (off-white, or a plant's colour on that plant's screens),
 * the ink the status bar is drawn in, and the bottom. The bar (TabBar or ActionBar) floats over the content, so a list
 * visibly runs under it; a screen without one still gets the home indicator.
 */
export const PhoneScreen = ({
  ground = 'bg',
  sheet = false,
  top,
  bar,
  children,
}: {
  ground?: 'bg' | PlantColour;
  /** The screen is a coloured hero with a Sheet under it: the colour stays at the top, the off-white at the bottom. */
  sheet?: boolean;
  /** The AppBar. */
  top?: ReactNode;
  /** A TabBar or an ActionBar; both end with the home indicator. */
  bar?: ReactNode;
  children: ReactNode;
}) => (
  <div style={{ color: 'var(--color-ink)' }}>
    <DeviceScreen
      background={
        ground === 'bg'
          ? 'var(--color-bg)'
          : sheet
            ? `linear-gradient(${colourOf(ground)} 50%, var(--color-bg) 50%)`
            : colourOf(ground)
      }
      top={top}
      overlay={bar ?? <HomeIndicator />}
    >
      {children}
    </DeviceScreen>
  </div>
);
