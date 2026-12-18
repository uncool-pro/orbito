import { useCallback, useLayoutEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

import { setZoom, useShell } from '../app/shell/state';
import { zoomAt } from '../canvas/camera';
import type { Camera } from '../canvas/camera';
import { CanvasController } from '../canvas/controller';
import { fitIn, freeArea } from '../canvas/fit';
import { placeWorld } from '../canvas/place';
import { placeDots } from '../board/dots';
import { isTextField } from '../dom';

/** Never closer than the real size when the board is fitted: a component is judged at 1:1, and zoomed in by hand. */
const FIT_MAX_K = 1;
/**
 * Never further than this when the board opens: a wide component set fitted whole would be too small to read. Then the
 * board opens at this size from its top left corner, the documentation and the first variants in view, like a design
 * file opens on its page.
 */
const OPEN_MIN_K = 0.8;
const OPEN_PAD = 24;

/** What a layer over the canvas gets: the canvas, its camera and the set of what follows the camera. */
export type CanvasParts = {
  root: RefObject<HTMLDivElement | null>;
  ctrl: RefObject<CanvasController | null>;
  moved: RefObject<Set<() => void>>;
};

/**
 * A page of the catalog laid out on a canvas, like a design file: the content sits on a dotted board that pans and zooms
 * like the board of screens. It opens fitted when that is readable, else at a readable size from its top left corner;
 * Shift+1 and the island's Fit show the whole of it. A layer (picking, measuring) is drawn over it apart, so that only
 * the layer redraws while the camera moves.
 */
export const CatalogCanvas = ({
  children,
  layer,
}: {
  children: ReactNode;
  layer?: (parts: CanvasParts) => ReactNode;
}) => {
  const { canvas, options } = useShell();
  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const ctrl = useRef<CanvasController | null>(null);
  const touched = useRef(false);
  const wheel = useRef(options.wheelZooms);
  // what follows the camera besides the world: only the measuring layer, which redraws itself (the board never does)
  const moved = useRef(new Set<() => void>());

  wheel.current = options.wheelZooms;

  /** The whole board in the part of the canvas nothing covers, never closer than 1:1. */
  const fit = useCallback((): Camera => {
    const box = content.current;

    return fitIn(
      { x: 0, y: 0, w: box?.offsetWidth ?? 1, h: box?.offsetHeight ?? 1 },
      freeArea(root.current),
      FIT_MAX_K,
    );
  }, []);
  /** The first view: the whole board when it is readable, else its top left corner at a readable size. */
  const opening = useCallback((): Camera => {
    const whole = fit();
    const area = freeArea(root.current);

    return whole.k >= OPEN_MIN_K ? whole : { k: OPEN_MIN_K, x: area.x + OPEN_PAD, y: area.y + OPEN_PAD };
  }, [fit]);

  useLayoutEffect(() => {
    const el = root.current;

    if (!el) return;
    const placer = world.current ? placeWorld(world.current) : null;
    const grid = dots.current ? placeDots(dots.current) : null;
    const controller = new CanvasController(el, {
      initial: opening(),
      onChange: (cam) => {
        placer?.place(cam);
        grid?.place(cam);
        setZoom(cam.k);
        for (const f of moved.current) f();
      },
      scrollerAt: () => null,
      isUi: (target) => !!target.closest('[data-pd-ui]'),
      prefs: () => ({ wheelZooms: wheel.current }),
    });

    ctrl.current = controller;
    controller.set(controller.camera);
    // a zoom or a fit by hand is the person's view: the board is not fitted again over it
    canvas.current = {
      zoomBy: (f) => {
        touched.current = true;
        controller.set(zoomAt(controller.camera, f, el.clientWidth / 2, el.clientHeight / 2));
      },
      fit: () => {
        touched.current = true;
        controller.set(fit());
      },
    };
    touched.current = false;
    const touch = () => (touched.current = true);
    // the components load their fonts and pictures after the first paint: fit again until the person moves the board
    const ro = new ResizeObserver(() => {
      if (!touched.current && el.clientWidth && el.clientHeight) controller.set(opening());
    });
    const key = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.code !== 'Digit1' || isTextField(e.target)) return;
      touched.current = true;
      controller.set(fit());
    };

    ro.observe(el);
    if (content.current) ro.observe(content.current);
    el.addEventListener('pointerdown', touch);
    el.addEventListener('wheel', touch, { passive: true });
    window.addEventListener('keydown', key);

    return () => {
      ro.disconnect();
      el.removeEventListener('pointerdown', touch);
      el.removeEventListener('wheel', touch);
      window.removeEventListener('keydown', key);
      controller.destroy();
      placer?.release();
      grid?.release();
      ctrl.current = null;
      canvas.current = null;
    };
  }, [canvas, fit, opening]);

  return (
    <div ref={root} className="pd-dsb">
      <div ref={dots} className="pd-dots" aria-hidden="true" />
      <div ref={world} className="pd-dsb__world">
        <div ref={content} className="pd-dsb__content">
          {children}
        </div>
      </div>
      {layer?.({ root, ctrl, moved })}
    </div>
  );
};
