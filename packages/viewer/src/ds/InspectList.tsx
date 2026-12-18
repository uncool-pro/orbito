import { useMemo } from 'react';

import { useViewer } from '../app/context';
import { scaleOf } from '../app/Measure';
import { useT } from '../i18n';
import { computedOf, inspectLines, tokenIndex } from './inspect';

/** The project's tokens by what they hold, colours as the browser computes them (rgb), however a token writes them. */
const useTokenIndex = () => {
  const { ds } = useViewer();

  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    // a colour as the browser computes it (rgb), however the token writes it (hsl, a name, another token)
    const probe = document.createElement('i');
    const colours = new Set((ds.report.tokens.color ?? []).map((t) => t.name));

    probe.hidden = true;
    document.body.append(probe);
    const resolved = new Map(
      [...colours].map((name) => {
        probe.style.color = '';
        probe.style.color = `var(--${name})`;

        return [name, getComputedStyle(probe).color];
      }),
    );

    probe.remove();

    return tokenIndex(ds.report.tokens, (name) => resolved.get(name) ?? css.getPropertyValue(`--${name}`));
  }, [ds]);
};

/**
 * One element of a component or a screen read like a design tool's Inspect tab: what it is (its tag and text), then its
 * size, padding, gap, corners, border, fill, text colour and type, each named by the token that holds it. The same for a
 * component picked in the catalog and an element pinned on a screen of the board (Dev mode).
 */
export const InspectList = ({ el }: { el: Element }) => {
  const t = useT();
  const index = useTokenIndex();
  const lines = useMemo(() => inspectLines(computedOf(el, scaleOf(el)), index), [el, index]);
  const text = el.textContent?.trim().replace(/\s+/g, ' ') ?? '';

  return (
    <>
      <p className="pd-insp__fine">
        <code>{el.tagName.toLowerCase()}</code>
        {text && ` “${text.length > 40 ? `${text.slice(0, 40)}…` : text}”`}
      </p>
      <dl className="pd-dsb-inspect">
        {lines.map((l) => (
          <div key={l.label} className="pd-dsb-inspect__row">
            <dt>{t.dsbLine[l.label as keyof typeof t.dsbLine] ?? l.label}</dt>
            <dd>
              <span>{l.value}</span>
              {l.token && <code className="pd-dsb-inspect__token">{l.token}</code>}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
};
