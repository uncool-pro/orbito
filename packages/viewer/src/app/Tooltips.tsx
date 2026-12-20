import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { placeTip } from './tipPlace';

/** How long the pointer rests on a button before its tooltip shows. */
const DELAY = 350;
/** After a tooltip went, the next one shows at once for this long: moving along a row of buttons does not wait again. */
const WARM = 700;

type Shown = { el: HTMLElement; text: string };

const tipOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;

/**
 * The tooltip of Orbito's own buttons. A button names itself with `aria-label` and, when its name is not obvious from
 * the icon, also says it with `data-tip="…"`: the browser's own `title` tooltip comes late, stands under the pointer
 * (over the next button or card) and does not show for the keyboard. One label serves the whole app: it shows after a
 * short rest of the pointer or at once on keyboard focus, stands next to the button inside the window (`placeTip`), never
 * takes the pointer, and goes with a click, a key, a scroll or the pointer leaving. It lives in the top layer (a popover),
 * so it is also above a dialog that is open. Mounted once, in `index.tsx`.
 */
export const Tooltips = () => {
  const [shown, setShown] = useState<Shown | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    let pending: HTMLElement | null = null;
    let current: HTMLElement | null = null;
    let wentAt = Number.NEGATIVE_INFINITY;

    const cancel = () => {
      window.clearTimeout(timer);
      pending = null;
    };
    const show = (el: HTMLElement) => {
      const text = el.dataset.tip;

      if (!text) return;
      cancel();
      current = el;
      setShown({ el, text });
    };
    const hide = () => {
      cancel();
      if (!current) return;
      current = null;
      wentAt = performance.now();
      setShown(null);
    };

    const over = (e: PointerEvent) => {
      // a finger has no hover: a touch must not leave a tooltip behind
      if (e.pointerType === 'touch') return;
      const el = tipOf(e.target);

      if (!el || el === current || el === pending) return;
      cancel();
      if (current || performance.now() - wentAt < WARM) return show(el);
      pending = el;
      timer = window.setTimeout(() => show(el), DELAY);
    };
    const out = (e: PointerEvent) => {
      const el = tipOf(e.target);

      if (!el || el.contains(e.relatedTarget as Node | null)) return;
      if (el === pending) cancel();
      if (el === current) hide();
    };
    // a key brings the focus to a button: it shows at once; a click that focuses it does not (`:focus-visible`)
    const focus = (e: FocusEvent) => {
      const el = tipOf(e.target);

      if (el?.matches(':focus-visible')) show(el);
    };
    const blur = (e: FocusEvent) => {
      const el = tipOf(e.target);

      if (el && (el === current || el === pending)) hide();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();

    const on = { capture: true, passive: true } as const;

    document.addEventListener('pointerover', over, on);
    document.addEventListener('pointerout', out, on);
    document.addEventListener('focusin', focus, on);
    document.addEventListener('focusout', blur, on);
    document.addEventListener('pointerdown', hide, on);
    document.addEventListener('wheel', hide, on);
    document.addEventListener('scroll', hide, on);
    document.addEventListener('keydown', key, on);
    window.addEventListener('blur', hide);

    return () => {
      cancel();
      document.removeEventListener('pointerover', over, on);
      document.removeEventListener('pointerout', out, on);
      document.removeEventListener('focusin', focus, on);
      document.removeEventListener('focusout', blur, on);
      document.removeEventListener('pointerdown', hide, on);
      document.removeEventListener('wheel', hide, on);
      document.removeEventListener('scroll', hide, on);
      document.removeEventListener('keydown', key, on);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // while one shows: it goes when its button leaves the page, and follows the text when the button changes it ("Copy" → "Copied")
  useEffect(() => {
    if (!shown) return;
    const watch = new MutationObserver(() => {
      const text = shown.el.isConnected ? shown.el.dataset.tip : undefined;

      if (!text) setShown(null);
      else if (text !== shown.text) setShown({ el: shown.el, text });
    });

    watch.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-tip'],
    });

    return () => watch.disconnect();
  }, [shown]);

  // in the top layer first, so it has its size; then next to its button, before the first paint
  useLayoutEffect(() => {
    const label = tip.current;

    if (!shown || !label) {
      setAt(null);

      return;
    }
    try {
      if (!label.matches(':popover-open')) label.showPopover();
    } catch {
      // no popover in this browser: the label is a fixed box with its own z-index, as good in everything but a dialog
    }
    const box = shown.el.getBoundingClientRect();
    const size = label.getBoundingClientRect();
    const { left, top } = placeTip(
      box,
      { width: size.width, height: size.height },
      { width: innerWidth, height: innerHeight },
    );

    setAt({ left, top });
  }, [shown]);

  if (!shown) return null;

  return (
    <div
      ref={tip}
      popover="manual"
      role="tooltip"
      className="pd-tip"
      data-pd-ui
      data-placed={at ? '' : undefined}
      style={at ?? undefined}
    >
      {shown.text}
    </div>
  );
};
