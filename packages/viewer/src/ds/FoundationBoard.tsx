import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import type { Token } from '@uncool-pro/orbito-core';

import { useViewer } from '../app/context';
import { go, lastCanvasHash } from '../app/routes';
import { popoverOwnsKeys } from '../app/shell/panels';
import { setInspectorExtra } from '../app/shell/state';
import { isTextField } from '../dom';
import { useT } from '../i18n';
import { CatalogCanvas } from './CatalogCanvas';
import type { CanvasParts } from './CatalogCanvas';
import {
  colourRoles,
  contrastNotes,
  describeTypeStyle,
  groupTitle,
  isPlainColour,
  parseTypeStyle,
  sampleKind,
  usedWeights,
} from './model';
import type { ContrastNote, SampleKind, TypeStyle } from './model';

/** A token as the board shows it: what the samples and the table need besides the token itself. */
type Ctx = { all: ReadonlyMap<string, Token>; fonts: ReadonlyMap<string, Token>; type: readonly Token[] };

const v = (tok: Token) => `var(--${tok.name})`;

/**
 * A foundation of the design system (colour, typography, spacing…) laid out like a page of a design library: a card that
 * says what the group is for on the left, and a sheet on the right with the values drawn as samples (a box as wide as a
 * space, a square with the corner, a card with the shadow, a dot that moves with the timing), then the table of tokens
 * with their values as pills and what each is for. Colours stand in groups by what they do, with the contrast of every
 * text colour on its backgrounds. A click on a token reads it in the right panel. The board pans and zooms like the
 * component boards; the samples are the catalog's own drawing, set with the project's tokens.
 */
export const FoundationBoard = ({ group }: { group: string }) => {
  const { report } = useViewer().ds;
  const list = report.tokens[group] ?? [];
  const ctx = useMemo<Ctx>(
    () => ({
      all: new Map(
        Object.values(report.tokens)
          .flat()
          .map((x) => [x.name, x]),
      ),
      fonts: new Map((report.tokens.font ?? []).map((x) => [x.name, x])),
      type: report.tokens.type ?? [],
    }),
    [report.tokens],
  );

  return (
    <CatalogCanvas layer={(parts) => <TokenLayer {...parts} group={group} list={list} ctx={ctx} />}>
      <div className="pd-fnd__page">
        <FoundationCard group={group} list={list} ctx={ctx} />
        <Sheet group={group} list={list} ctx={ctx} />
      </div>
    </CatalogCanvas>
  );
};

/** The head of the page: the group's name and what it is for, beside how many tokens it has and its groups or weights. */
const FoundationCard = memo(function FoundationCard({ group, list, ctx }: { group: string; list: Token[]; ctx: Ctx }) {
  const t = useT();
  const missing = list.filter((x) => !x.usage).length;
  const weights = group === 'type' ? usedWeights(list.map((x) => parseTypeStyle(x.value, ctx.fonts))) : [];

  return (
    <header className="pd-fnd__head">
      <div className="pd-dsb__dochead">
        <span className="pd-eyebrow">{t.foundations}</span>
        <h1 className="pd-dsb__title">{groupTitle(t.groups, group)}</h1>
        <p className="pd-dsb__lead">{t.groupLeads[group] ?? t.groupLeadOther}</p>
        {missing > 0 && <p className="pd-dsb__health">{t.fndNoUsage(missing)}</p>}
      </div>
      <dl className="pd-dsb__props">
        <dt>{t.fndTokens}</dt>
        <dd>
          <span className="pd-dsb__pill">
            {group === 'type' ? t.stylesCount(list.length) : t.tokensCount(list.length)}
          </span>
        </dd>
        {group === 'color' && (
          <>
            <dt>{t.fndGroups}</dt>
            <dd>
              {colourRoles(list).map((r) => (
                <span key={r.key} className="pd-dsb__pill">
                  {t.colourRoles[r.key] ?? groupTitle({}, r.key)}
                </span>
              ))}
            </dd>
          </>
        )}
        {weights.length > 0 && (
          <>
            <dt>{t.fndWeights}</dt>
            <dd>
              {weights.map((w) => (
                <span key={w} className="pd-dsb__pill">
                  {w}
                </span>
              ))}
            </dd>
          </>
        )}
      </dl>
    </header>
  );
});

/** The sheet on the right: the samples of the group, then its table. */
const Sheet = memo(function Sheet({ group, list, ctx }: { group: string; list: Token[]; ctx: Ctx }) {
  const t = useT();
  // one kind for the whole group: the scale's layout and every drawing in it agree
  const kind = sampleKind(group, list);

  return (
    <section className="pd-fnd" aria-label={groupTitle(t.groups, group)}>
      {group === 'color' ? (
        <Colours list={list} ctx={ctx} />
      ) : group === 'type' ? (
        <Typography list={list} ctx={ctx} />
      ) : (
        <>
          <h2 className="pd-fnd__label">{t.fndScale}</h2>
          <div className={`pd-fnd__scale pd-fnd__scale--${kind}`}>
            {list.map((tok) => (
              <Sample key={tok.name} group={group} kind={kind} tok={tok} ctx={ctx} />
            ))}
          </div>
          <Table list={list} />
        </>
      )}
    </section>
  );
});

/** One step of a scale: the value drawn, its name and its value under it. */
const Sample = ({ group, kind, tok, ctx }: { group: string; kind: SampleKind; tok: Token; ctx: Ctx }) => (
  <button type="button" className="pd-fnd__sample" data-pd-token={tok.name}>
    <span className="pd-fnd__draw">
      <Drawing kind={kind} tok={tok} ctx={ctx} />
    </span>
    <b>{short(tok.name, group)}</b>
    <small>{tok.value}</small>
  </button>
);

/** `space-4` → `4`, `radius-md` → `md`: the step's own name under its sample; the table keeps the whole one. */
const short = (name: string, group: string) => {
  const rest = name.startsWith(`${group}-`) ? name.slice(group.length + 1) : name;

  return rest || name;
};

const isDuration = (value: string) => /^\d*\.?\d+m?s$/.test(value.trim());

/** The value of a token drawn: what a designer would see on a foundations page of a design library. */
const Drawing = ({ kind, tok, ctx }: { kind: SampleKind; tok: Token; ctx: Ctx }) => {
  switch (kind) {
    case 'space':
      return (
        <>
          <i className="pd-fnd__space" style={{ width: v(tok) }} />
          <i className="pd-fnd__arrow" style={{ width: v(tok) }} />
        </>
      );
    case 'radius':
      return <i className="pd-fnd__radius" style={{ borderRadius: v(tok) }} />;
    case 'shadow':
      return <i className="pd-fnd__shadow" style={{ boxShadow: v(tok) }} />;
    case 'motion':
      return isDuration(tok.value) ? (
        <i className="pd-fnd__motion">
          <i style={{ animationDuration: `calc(${v(tok)} * 6)` }} />
        </i>
      ) : (
        <Curve tok={tok} />
      );
    case 'size': {
      // drawn at its size; a size wider than the sheet is cut at its edge, and the cut shows
      const px = toPx(tok.value);
      const cut = px > SIZE_MAX;

      return (
        <i
          className={`pd-fnd__size${cut ? ' is-cut' : ''}`}
          style={{
            width: cut ? SIZE_MAX : `max(${v(tok)}, -1 * ${v(tok)})`,
            height: `min(max(${v(tok)}, -1 * ${v(tok)}), 64px)`,
          }}
        />
      );
    }
    case 'tracking':
      return (
        <span className="pd-fnd__tracking" style={{ letterSpacing: v(tok), font: firstType(ctx) }}>
          Aa Bb Cc
        </span>
      );
    case 'font':
      return (
        <span className="pd-fnd__font" style={{ fontFamily: v(tok) }}>
          Aa
        </span>
      );
    case 'filter':
      // a blur works on what is behind a pane of glass; any other filter on the picture itself, after it beside before
      return /blur\(/.test(tok.value) ? (
        <span className="pd-fnd__effect">
          <Ground />
          <i
            className="pd-fnd__effect-glass"
            style={{ backdropFilter: v(tok), WebkitBackdropFilter: v(tok) } as CSSProperties}
          />
        </span>
      ) : (
        <span className="pd-fnd__effect is-split">
          <Ground />
          <span className="pd-fnd__effect-after" style={{ filter: v(tok) }}>
            <Ground />
          </span>
        </span>
      );
    case 'colour':
      return <i className="pd-fnd__chip" style={{ background: v(tok) }} />;
    default:
      return <span className="pd-fnd__value">{tok.value}</span>;
  }
};

/** A length in px, as far as it can be told without the page: px, and rem or em at 16px; a negative one as its size. */
const toPx = (value: string) => {
  const m = value.trim().match(/^(-?[\d.]+)(px|r?em)$/);

  return m ? Math.abs(Number.parseFloat(m[1] as string)) * (m[2] === 'px' ? 1 : 16) : 0;
};

/** The widest a size is drawn on the sheet. */
const SIZE_MAX = 880;

/** A ground that shows what a filter or a blur does: soft stripes with a line of text over them. */
const Ground = () => (
  <span className="pd-fnd__effect-ground" aria-hidden="true">
    Aa Bb
  </span>
);

/** The type the project sets its text in, for a sample of letter spacing: its first type style. */
const firstType = (ctx: Ctx) => {
  const first = ctx.type[0];

  return first ? `var(--${first.name})` : undefined;
};

/** The easings CSS names, as the curves they stand for. */
const EASINGS: Record<string, number[]> = {
  ease: [0.25, 0.1, 0.25, 1],
  linear: [0, 0, 1, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};

/** An easing as its curve, with a dot that runs along the time it takes. */
const Curve = ({ tok }: { tok: Token }) => {
  const m = tok.value.match(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
  const [x1, y1, x2, y2] = m ? m.slice(1).map(Number) : (EASINGS[tok.value.trim()] ?? EASINGS.ease!);
  const S = 96;
  const p = (x: number, y: number) => `${(x * S).toFixed(1)} ${((1 - y) * S).toFixed(1)}`;

  return (
    <span className="pd-fnd__curve">
      <svg viewBox={`-4 -4 ${S + 8} ${S + 8}`} width={S + 8} height={S + 8} aria-hidden="true">
        <path d={`M ${p(0, 0)} L ${p(1, 1)}`} className="pd-fnd__curve-base" />
        <path d={`M ${p(0, 0)} C ${p(x1!, y1!)} ${p(x2!, y2!)} ${p(1, 1)}`} className="pd-fnd__curve-line" />
      </svg>
      <i className="pd-fnd__motion is-eased">
        <i style={{ animationTimingFunction: v(tok) }} />
      </i>
    </span>
  );
};

/** The tokens as a table: the name as a pill, the value as pills, what it is for. */
const Table = ({ list, values }: { list: Token[]; values?: (tok: Token) => string[] }) => {
  const t = useT();

  return (
    <div className="pd-fnd__table">
      <div className="pd-fnd__tr is-head" aria-hidden="true">
        <span>{t.fndToken}</span>
        <span>{t.fndValue}</span>
        <span>{t.fndUse}</span>
      </div>
      {list.map((tok) => (
        <button key={tok.name} type="button" className="pd-fnd__tr" data-pd-token={tok.name}>
          <span>
            <code className="pd-fnd__name">{tok.name}</code>
          </span>
          <span className="pd-fnd__values">
            {(values?.(tok) ?? [tok.value]).map((x) => (
              <code key={x} className="pd-fnd__val">
                {x}
              </code>
            ))}
          </span>
          <span className={tok.usage ? 'pd-fnd__use' : 'pd-fnd__use pd-warn'}>{tok.usage || t.noUsage}</span>
        </button>
      ))}
    </div>
  );
};

// ---- colour

/**
 * Colours in groups by what they do, each a row of swatches; then every colour on the backgrounds it sits on, as text
 * and as a part that is not text.
 */
const Colours = ({ list, ctx }: { list: Token[]; ctx: Ctx }) => {
  const t = useT();
  const pairs = list.flatMap((tok) => contrastNotes(tok, ctx.all).map((note) => ({ tok, note })));

  return (
    <>
      {colourRoles(list).map((role) => (
        <div key={role.key} className="pd-fnd__group">
          <h2 className="pd-fnd__label">{t.colourRoles[role.key] ?? groupTitle({}, role.key)}</h2>
          <div className="pd-fnd__swatches">
            {role.tokens.map((tok) => (
              <button key={tok.name} type="button" className="pd-swatch" data-pd-token={tok.name}>
                <span className={`pd-swatch__chip${isPlainColour(tok.value) ? '' : ' is-see-through'}`}>
                  <i style={{ background: v(tok) }} />
                </span>
                <span className="pd-swatch__body">
                  <code className="pd-swatch__name">{tok.name}</code>
                  <code className="pd-swatch__value">{tok.value}</code>
                  <span className={tok.usage ? 'pd-swatch__usage' : 'pd-swatch__usage pd-warn'}>
                    {tok.usage || t.noUsage}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {pairs.length > 0 && (
        <div className="pd-fnd__group">
          <h2 className="pd-fnd__label">{t.fndContrast}</h2>
          <div className="pd-fnd__pairs">
            {pairs.map(({ tok, note }) => (
              <Pair
                key={`${tok.name} ${note.on}${note.nonText ? ' shape' : ''}`}
                tok={tok}
                note={note}
                bg={ctx.all.get(note.on)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
};

/**
 * A colour on one of its backgrounds: the text itself (or, for a part that is not text, a ring drawn in it), the ratio
 * and the WCAG level.
 */
const Pair = ({ tok, note, bg }: { tok: Token; note: ContrastNote; bg?: Token }) => {
  const t = useT();
  const level = note.level === 'fail' ? t.contrastFail : (note.level ?? t.notMeasured);

  return (
    <button
      type="button"
      className={`pd-fnd__pair pd-contrast${note.level === 'fail' ? ' is-fail' : note.level === null ? ' is-unknown' : ''}`}
      data-pd-token={tok.name}
      style={{ background: bg ? v(bg) : undefined, color: v(tok) }}
    >
      {note.nonText ? (
        <span className="pd-fnd__pair-shape" style={{ borderColor: v(tok) }} aria-hidden="true" />
      ) : (
        <span className="pd-fnd__pair-aa">Aa</span>
      )}
      <span className="pd-fnd__pair-level">{level}</span>
      <span className="pd-fnd__pair-note">
        <code>{tok.name}</code>
        <small>
          {note.nonText ? `${t.contrastShapeOn} ` : `${t.contrastOn} `}
          {note.on}
          {note.ratio !== null ? ` · ${note.ratio.toFixed(2)}:1` : ''}
        </small>
      </span>
    </button>
  );
};

// ---- typography

/** The typeface on light and on dark, then each style as a line of its own text with its numbers as pills. */
const Typography = ({ list, ctx }: { list: Token[]; ctx: Ctx }) => {
  const t = useT();
  const styles = list.map((tok) => parseTypeStyle(tok.value, ctx.fonts));
  const face = [...ctx.fonts.values()][0];
  const family = face ? v(face) : undefined;
  const name = styles.find(Boolean)?.family;
  const pills = (s: TypeStyle | null, tok: Token) => (s ? typePills(s) : [tok.value]);

  return (
    <>
      {name && (
        <section className="pd-fnd__faces pd-specimen" aria-label={t.typeface}>
          {['is-light', 'is-dark'].map((tone) => (
            <div key={tone} className={`pd-fnd__face ${tone}`} style={{ fontFamily: family ?? name }}>
              <b>{name}</b>
              <span>{t.specimenUpper}</span>
              <span>{t.specimenLower}</span>
            </div>
          ))}
        </section>
      )}
      <h2 className="pd-fnd__label">{t.fndStyles}</h2>
      <div className="pd-fnd__types">
        {list.map((tok, i) => (
          <button key={tok.name} type="button" className="pd-typestyle" data-pd-token={tok.name}>
            <span className="pd-typestyle__sample" style={{ font: v(tok) }}>
              {t.specimenSentence}
            </span>
            <span className="pd-typestyle__info">
              <code className="pd-fnd__name">{tok.name}</code>
              <span className="pd-fnd__values">
                {pills(styles[i] ?? null, tok).map((x) => (
                  <code key={x} className="pd-fnd__val">
                    {x}
                  </code>
                ))}
              </span>
              <span className={tok.usage ? 'pd-fnd__use' : 'pd-fnd__use pd-warn'}>{tok.usage || t.noUsage}</span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
};

/** `Weight 800`, `Size 60px`, `Line 0.92`: the numbers of a style as separate pills. */
const typePills = (s: TypeStyle) =>
  [`Weight ${s.weight}`, `Size ${s.size}`, s.lineHeight ? `Line ${s.lineHeight}` : '', s.family].filter(Boolean);

// ---- picking a token

/**
 * A click on a sample, a swatch or a row reads that token in the right panel: its value, what it is for and, for a text
 * colour, its contrast. A click on the empty board, or Esc, lets go; Esc with nothing picked leads back to the board or
 * flows you came from, like every page of the catalog.
 */
const TokenLayer = ({ root, ctrl, group, list, ctx }: CanvasParts & { group: string; list: Token[]; ctx: Ctx }) => {
  const [picked, setPicked] = useState<string | null>(null);
  const pickedNow = useRef<string | null>(null);

  pickedNow.current = picked;
  useEffect(() => {
    const el = root.current;

    if (!el) return;
    const click = (e: MouseEvent) => {
      if (ctrl.current?.consumeDrag()) return;
      const hit = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-pd-token]') : null;

      setPicked(hit?.dataset.pdToken ?? null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isTextField(e.target) || popoverOwnsKeys(e.target)) return;
      if (pickedNow.current === null) go(lastCanvasHash());
      else setPicked(null);
    };

    el.addEventListener('click', click);
    window.addEventListener('keydown', key);

    return () => {
      el.removeEventListener('click', click);
      window.removeEventListener('keydown', key);
    };
  }, [root, ctrl]);

  // the picked token stands out on the board: every place it is drawn
  useEffect(() => {
    const el = root.current;

    if (!el) return;
    for (const x of el.querySelectorAll<HTMLElement>('[data-pd-token]'))
      x.classList.toggle('is-picked', x.dataset.pdToken === picked);
  }, [root, picked]);

  useEffect(() => {
    const tok = list.find((x) => x.name === picked);

    setInspectorExtra(<TokenPanel group={group} tok={tok} count={list.length} ctx={ctx} />);

    return () => setInspectorExtra(null);
  }, [group, list, picked, ctx]);

  return null;
};

/** The right panel: the picked token, else the group and how to read a token. */
const TokenPanel = ({ group, tok, count, ctx }: { group: string; tok?: Token; count: number; ctx: Ctx }) => {
  const t = useT();
  const title = groupTitle(t.groups, group);

  if (!tok)
    return (
      <section className="pd-insp pd-dsb-panel" aria-label={title}>
        <h4>{t.foundations}</h4>
        <p className="pd-insp__featurename">{title}</p>
        <p className="pd-insp__fine">{group === 'type' ? t.stylesCount(count) : t.tokensCount(count)}</p>
        <p className="pd-insp__fine">{t.fndClickHint}</p>
      </section>
    );
  const style = group === 'type' ? parseTypeStyle(tok.value, ctx.fonts) : null;
  const notes = contrastNotes(tok, ctx.all);
  const rows: [string, ReactNode][] = [
    [t.fndValue, <code key="v">{tok.value}</code>],
    ...(style ? ([[t.fndStyle, describeTypeStyle(style)]] as [string, ReactNode][]) : []),
    [t.fndCss, <code key="c">{`var(--${tok.name})`}</code>],
  ];

  return (
    <section className="pd-insp pd-dsb-panel" aria-label={tok.name}>
      <h4>{title}</h4>
      <p className="pd-insp__featurename">
        <code>{tok.name}</code>
      </p>
      {sampleKind(group, [tok]) === 'colour' && (
        <span className={`pd-fnd__panelchip${isPlainColour(tok.value) ? '' : ' is-see-through'}`}>
          <i style={{ background: v(tok) }} />
        </span>
      )}
      <dl className="pd-dsb-inspect">
        {rows.map(([k, x]) => (
          <div key={k} className="pd-dsb-inspect__row">
            <dt>{k}</dt>
            <dd>{x}</dd>
          </div>
        ))}
      </dl>
      <p className={tok.usage ? 'pd-insp__fine' : 'pd-insp__fine pd-warn'}>{tok.usage || t.noUsage}</p>
      {notes.map((n) => (
        <p key={`${n.on}${n.nonText ? ' shape' : ''}`} className={`pd-contrast${n.level === 'fail' ? ' is-fail' : ''}`}>
          {n.ratio !== null ? `${n.ratio.toFixed(2)}:1 ` : ''}
          {n.nonText ? t.contrastShapeOn : t.contrastOn} {n.on} ·{' '}
          {n.level === 'fail' ? t.contrastFail : (n.level ?? t.notMeasured)}
        </p>
      ))}
      <p className="pd-insp__fine">{t.fndPickedHint}</p>
    </section>
  );
};
