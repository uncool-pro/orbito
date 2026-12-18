import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { useSettings } from '../settings';
import { hintsOn, leadsSomewhere, readHints } from './hintGeometry';
import type { Hint } from './hintGeometry';

// the whole animation (styles/prototype.css); the layer is taken away when it is over
const SHOW_MS = 950;

/**
 * A click in the prototype on a spot that leads nowhere lights every link of the screen for a moment, as Figma does, because
 * a mockup is a designed screen where not everything can be clicked. A separate layer over the screen, like the measure
 * layer: nothing inside the screen changes. The rectangles are read at the click, so they are right at any zoom and scroll,
 * and a new click while it shows starts it again. Settings → Only me can turn it off.
 */
export const Hints = ({ stage }: { stage: RefObject<HTMLElement | null> }) => {
  const { local } = useSettings();
  const on = hintsOn(local);
  const layer = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<{ n: number; boxes: Hint[] } | null>(null);
  const count = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const host = stage.current;

    if (!host || !on) return;
    const click = (e: MouseEvent) => {
      const target = e.target;
      const frame = host.querySelector<HTMLElement>('.pd-stage__frame');
      const at = layer.current?.getBoundingClientRect();

      // the pan plate and Orbito's own layers are not a click on the screen; a link does what it does
      if (!(target instanceof Element) || !frame || !at || target.closest('.pd-pan')) return;
      if (leadsSomewhere(target)) return;
      const boxes = readHints(frame, { x: at.left, y: at.top });

      clearTimeout(timer.current);
      if (!boxes.length) return setShown(null);
      count.current += 1;
      setShown({ n: count.current, boxes });
      timer.current = setTimeout(() => setShown(null), SHOW_MS);
    };

    // in the capture phase, so a screen that stops the event still gets its hints
    host.addEventListener('click', click, true);

    return () => {
      host.removeEventListener('click', click, true);
      clearTimeout(timer.current);
    };
  }, [stage, on]);

  // turned off while it shows
  useEffect(() => {
    if (!on) setShown(null);
  }, [on]);

  return (
    <div ref={layer} className="pd-hints" aria-hidden="true">
      {shown && (
        // a new key restarts the animation
        <div key={shown.n} className="pd-hints__show">
          {shown.boxes.map((b, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: the boxes are drawn once for a click and never reordered
              key={i}
              className="pd-hints__box"
              style={{ left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: b.radius }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
