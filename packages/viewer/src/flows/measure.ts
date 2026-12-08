/** Width in px of a diagram label (12 px, the interface font), measured on a canvas; a rough guess where there is none. */
export const makeMeasure = (): ((text: string) => number) => {
  const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');

  if (!ctx) return (text) => text.length * 6.4;
  ctx.font = '500 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const cache = new Map<string, number>();

  return (text) => {
    const hit = cache.get(text);

    if (hit !== undefined) return hit;
    const w = ctx.measureText(text).width;

    cache.set(text, w);

    return w;
  };
};
