import { useEffect, useRef, useState } from 'react';

import type { SatelliteView } from '@uncool-pro/orbito-core';

import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { launchSatellite } from '../app/launch';
import { useT } from '../i18n';

/** How long the switch keeps showing the person's choice while the project reloads before the data says it too. */
const WAIT_FOR_DATA = 3000;

/**
 * The person's launch of one satellite. The switch shows the choice at once and keeps it until the reloaded project says
 * the same (the state always comes from the data, never from here); a refusal puts it back and keeps the message.
 */
export const useLaunch = (s: SatelliteView) => {
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef(0);

  useEffect(() => {
    if (wanted !== null && s.on === wanted) setWanted(null);
  }, [s.on, wanted]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const toggle = async () => {
    const next = !(wanted ?? s.on);

    setError(null);
    setWanted(next);
    const result = await launchSatellite(s.id, next);

    if (result.ok) {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setWanted(null), WAIT_FOR_DATA);
    } else {
      setError(result.error);
      setWanted(null);
    }
  };

  return { checked: wanted ?? s.on, busy: wanted !== null, error, toggle };
};

/**
 * The switch of a satellite. A satellite that is always on shows a padlock and cannot be moved; where Orbito runs without
 * a dev server (a static build) nothing can be written, so every switch is off limits and says why.
 */
export const SatelliteSwitch = ({
  satellite,
  launch,
}: {
  satellite: SatelliteView;
  launch: ReturnType<typeof useLaunch>;
}) => {
  const { dev } = useViewer();
  const t = useT();
  const locked = satellite.always;
  const tip = locked ? t.switchLocked : !dev ? t.switchStatic : undefined;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={launch.checked}
      aria-label={launch.checked ? t.switchOff(satellite.title) : t.switchOn(satellite.title)}
      className={`pd-switch${launch.checked ? ' is-on' : ''}${locked ? ' is-locked' : ''}${
        satellite.state === 'on-its-way' && !launch.busy ? ' is-way' : ''
      }`}
      disabled={locked || !dev || launch.busy}
      title={tip}
      onClick={() => void launch.toggle()}
    >
      <span className="pd-switch__knob">{locked && <Icon name="lock" size={12} />}</span>
    </button>
  );
};
