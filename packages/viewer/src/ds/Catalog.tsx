import { useState } from 'react';
import type { ReactNode } from 'react';

import { TOKEN_GROUPS } from '@uncool-pro/orbito-core';
import type { ComponentDocs, DsComponent, DsIssue, Token } from '@uncool-pro/orbito-core';
import { FrameContext } from '@uncool-pro/orbito-runtime';

import { dsHash } from '../app/routes';
import { ErrorBoundary } from '../app/ErrorBoundary';
import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { useSeat } from '../app/shell/state';
import { useT } from '../i18n';
import { CATALOG_LEVELS, contrastNotes, describeTypeStyle, parseTypeStyle, usedWeights, variantGrid } from './model';
import type { ContrastNote, VariantGrid } from './model';

type Variant = ComponentDocs<ReactNode>['variants'][number];

/**
 * The design-system catalog: a reference for product designers. The cover shows the foundations and a tile for each
 * component, live; a component page leads with the component itself, then how to use it as do / don't cards, then a grid
 * of its variants and states; colours are swatches with their contrast, typography a specimen. What `orbito check ds`
 * found stays one click away. Every component is drawn inside `data-pd-content` (`Live`): nothing of the catalog's own
 * styles reaches it, and the rules here name their elements by class.
 */
export const Catalog = ({ section }: { section?: string }) => {
  const { ds } = useViewer();
  const t = useT();
  const { report } = ds;
  const issuesOf = (name: string) => report.issues.filter((i) => i.component === name);

  let content: ReactNode;

  if (!section) content = <Overview />;
  else if (section === 'health') content = <Issues issues={report.issues} />;
  else if (section.startsWith('tokens/')) content = <TokenGroup group={section.slice(7)} />;
  else {
    const c = report.components.find((x) => x.name === section);

    content = c ? (
      <ComponentPage key={c.name} c={c} docs={ds.docs.find((d) => d.component === c.name)} issues={issuesOf(c.name)} />
    ) : (
      <p>{t.notFound}</p>
    );
  }

  return (
    <div className="pd-ds">
      <main className="pd-ds__main">{content}</main>
    </div>
  );
};

/** One variant of a component, live, in the project's default viewport. */
const Live = ({ c, v }: { c: string; v: Variant }) => {
  const { project } = useViewer();

  return (
    <div data-pd-content style={{ width: v.width }}>
      <FrameContext.Provider value={{ mode: 'catalog', viewport: project.viewports[project.config.defaultViewport]! }}>
        <ErrorBoundary name={`${c} / ${v.name}`}>{v.render()}</ErrorBoundary>
      </FrameContext.Provider>
    </div>
  );
};

/** The background a variant is shown on: the one its docs name, else the project's `color-bg`. */
const stageBackground = (v?: Variant) => `var(--${v?.background ?? 'color-bg'}, #fff)`;

const Overview = () => {
  const { ds, project } = useViewer();
  const t = useT();
  const { report } = ds;
  const groups = Object.keys(report.tokens).filter((g) => report.tokens[g]?.length);

  return (
    <>
      <header className="pd-ds__head">
        <p className="pd-eyebrow">{project.config.title}</p>
        <div className="pd-ds__title">
          <h1>{t.designSystem}</h1>
          <HealthPill />
        </div>
        <p className="pd-lead">{t.dsIntro}</p>
      </header>
      {CATALOG_LEVELS.map((level) => {
        const list = report.components.filter((c) => c.level === level);

        return list.length ? (
          <section key={level} className="pd-ds__level">
            <h2>{t.levels[level]}</h2>
            <div className="pd-gallery">
              {list.map((c) => {
                const docs = ds.docs.find((d) => d.component === c.name);
                const first = docs?.variants[0];
                const rows = docs ? variantGrid(docs.variants).rows.length : 0;

                return (
                  <a key={c.name} href={dsHash(c.name)} className="pd-gallery__item">
                    <span
                      className={`pd-gallery__stage pd-gallery__stage--${c.level}`}
                      style={first ? { background: stageBackground(first) } : undefined}
                    >
                      {first ? (
                        <span className="pd-gallery__live" inert>
                          <Live c={c.name} v={first} />
                        </span>
                      ) : (
                        <span className="pd-muted">{t.noDocsShort}</span>
                      )}
                    </span>
                    <span className="pd-tilecaption">
                      <b>{c.name}</b>
                      <small>{rows > 1 ? t.variantsCount(rows) : t.level[c.level]}</small>
                    </span>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null;
      })}
      <h2>{t.foundations}</h2>
      <div className="pd-foundations">
        {groups.map((g) => (
          <a key={g} href={dsHash(`tokens/${g}`)} className="pd-foundation">
            <span className="pd-foundation__preview">
              <FoundationPreview group={g} tokens={report.tokens[g]!} />
            </span>
            <span className="pd-tilecaption">
              <b>{t.groups[g] ?? g}</b>
              <small>
                {g === 'type' ? t.stylesCount(report.tokens[g]!.length) : t.tokensCount(report.tokens[g]!.length)}
              </small>
            </span>
          </a>
        ))}
      </div>
    </>
  );
};

/** The colours a picture can show: plain ones, not gradients or translucent veils. */
const plainColours = (tokens: Token[]) => {
  const plain = tokens.filter((tok) => /^#[0-9a-f]{3,8}$/i.test(tok.value.trim()));

  return (plain.length >= 3 ? plain : tokens).slice(0, 6);
};

/** Small pictures of a token group for the overview: a strip of colours, a type sample, bars of spacing… */
const FoundationPreview = ({ group, tokens }: { group: string; tokens: Token[] }) => {
  const v = (tok: Token) => `var(--${tok.name})`;

  switch (group) {
    case 'color':
      return (
        <span className="pd-fp-colors">
          {plainColours(tokens).map((tok) => (
            <i key={tok.name} style={{ background: v(tok) }} />
          ))}
        </span>
      );
    case 'type':
      return <span style={{ font: v(tokens[0]!), fontSize: 30, color: 'var(--pd-ink)' }}>Aa</span>;
    case 'font':
      return <span style={{ fontFamily: v(tokens[0]!), fontSize: 30, color: 'var(--pd-ink)' }}>Aa</span>;
    case 'space':
      return (
        <span className="pd-fp-space">
          {tokens.slice(0, 6).map((tok) => (
            <i key={tok.name} style={{ width: v(tok) }} />
          ))}
        </span>
      );
    case 'radius':
      return (
        <span className="pd-fp-radius">
          {tokens.slice(0, 3).map((tok) => (
            <i key={tok.name} style={{ borderRadius: v(tok) }} />
          ))}
        </span>
      );
    case 'shadow':
      return <i className="pd-fp-shadow" style={{ boxShadow: v(tokens[0]!) }} />;
    case 'motion':
      return <i className="pd-fp-motion" />;
    default:
      return <span className="pd-muted">{tokens.length}</span>;
  }
};

/** Whether the design system follows its rules, in a small pill next to the title that leads to the details. */
const HealthPill = () => {
  const { report } = useViewer().ds;
  const t = useT();
  const c = report.counts;
  const state = c.error ? 'is-error' : c.warning ? 'is-warning' : 'is-ok';

  return (
    <a href={dsHash('health')} className={`pd-healthpill ${state}`} title={t.checkHint}>
      <Icon name={state === 'is-ok' ? 'circle-check' : 'triangle-alert'} size={14} />
      {c.error + c.warning === 0 ? t.healthShort(0) : t.issuesFound(c.error, c.warning)}
    </a>
  );
};

/** Whether the design system follows its rules, in one quiet line that leads to the details. */
const HealthLine = () => {
  const { report } = useViewer().ds;
  const t = useT();
  const c = report.counts;
  const state = c.error ? 'is-error' : c.warning ? 'is-warning' : 'is-ok';

  return (
    <a href={dsHash('health')} className={`pd-healthline ${state}`}>
      <i />
      {c.error + c.warning === 0 ? t.allRulesPass : t.issuesFound(c.error, c.warning)}
      <small>{t.checkHint}</small>
    </a>
  );
};

const Issues = ({ issues }: { issues: DsIssue[] }) => {
  const t = useT();

  return (
    <>
      <h1>{t.health}</h1>
      <HealthLine />
      {issues.length > 0 && (
        <ul className="pd-issues">
          {issues.map((i, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the report lists issues in a fixed order and has no ids
            <IssueRow key={n} issue={i} />
          ))}
        </ul>
      )}
    </>
  );
};

const IssueRow = ({ issue: i }: { issue: DsIssue }) => (
  <li className={`is-${i.severity}`}>
    <div>
      <span className="pd-issue__sev">{i.severity}</span> <code>{i.rule}</code> {i.message}
    </div>
    {(i.file || i.hint) && (
      <small>
        {i.file && (
          <code>
            {i.file}
            {i.line ? `:${i.line}` : ''}
          </code>
        )}{' '}
        {i.hint}
      </small>
    )}
  </li>
);

// ---- components

const ComponentPage = ({ c, docs, issues }: { c: DsComponent; docs?: ComponentDocs<ReactNode>; issues: DsIssue[] }) => {
  const { overlays } = useSeat();
  const t = useT();
  const grid = variantGrid(docs?.variants ?? []);
  const guide: { do?: string[]; dont?: string[] } = docs?.guidelines ?? {};
  const usage = !!(guide.do?.length || guide.dont?.length);

  return (
    <>
      <header className="pd-ds__head">
        <div className="pd-ds__title">
          <h1>{c.name}</h1>
          <span className="pd-pill">{t.level[c.level]}</span>
        </div>
        {docs ? <p className="pd-lead">{docs.description}</p> : <p className="pd-lead pd-muted">{t.noDocs(c.name)}</p>}
        {overlays.paths && <code className="pd-ds-file">{c.file}</code>}
      </header>
      {grid.rows.length > 0 && (
        <div className={`pd-showcase${usage ? ' has-guides' : ''}`}>
          <Hero component={c.name} grid={grid} />
          {usage && (
            <div className="pd-guides">
              <GuideColumn kind="do" items={guide.do} />
              <GuideColumn kind="dont" items={guide.dont} />
            </div>
          )}
        </div>
      )}
      {grid.rows.length > 0 && (
        <>
          <h2 id="pd-variants">{grid.hasStates ? t.variantsStates : t.variants}</h2>
          {grid.hasStates ? (
            <VariantTable component={c.name} grid={grid} />
          ) : (
            <VariantTiles component={c.name} grid={grid} />
          )}
        </>
      )}
      <h2 id="pd-used">{t.relations}</h2>
      <dl className="pd-relations">
        <dt>{t.builtFrom}</dt>
        <dd>
          {c.uses.length ? (
            c.uses.map((n) => <Chip key={n} name={n} />)
          ) : (
            <span className="pd-muted">{t.onlyTokens}</span>
          )}
        </dd>
        <dt>{t.usedByComponents}</dt>
        <dd>
          {c.usedBy.length ? c.usedBy.map((n) => <Chip key={n} name={n} />) : <span className="pd-muted">—</span>}
        </dd>
      </dl>
      {issues.length > 0 && (
        <>
          <h2 id="pd-comp-health">{t.health}</h2>
          <ul className="pd-issues">
            {issues.map((i, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the report lists issues in a fixed order and has no ids
              <IssueRow key={n} issue={i} />
            ))}
          </ul>
        </>
      )}
    </>
  );
};

type Grid = VariantGrid<Variant>;

/** The component itself, large, on its background; with more than one variant a switch picks which one. */
const Hero = ({ component, grid }: { component: string; grid: Grid }) => {
  const t = useT();
  const [picked, setPicked] = useState(0);
  const row = grid.rows[Math.min(picked, grid.rows.length - 1)]!;
  const v = row.cells.find(Boolean)!;

  return (
    <figure className="pd-hero">
      <div className="pd-hero__stage" style={{ backgroundColor: stageBackground(v) }}>
        <Live c={component} v={v} />
      </div>
      {grid.rows.length > 1 && (
        <fieldset className="pd-segmented" aria-label={t.showVariant}>
          {grid.rows.map((r, i) => (
            <button
              key={r.name}
              type="button"
              className={i === picked ? 'is-on' : ''}
              aria-pressed={i === picked}
              onClick={() => setPicked(i)}
            >
              {r.name}
            </button>
          ))}
        </fieldset>
      )}
    </figure>
  );
};

/** Do / don't as cards: one card for each line the docs give. */
const GuideColumn = ({ kind, items }: { kind: 'do' | 'dont'; items?: string[] }) => {
  const t = useT();

  if (!items?.length) return null;

  return (
    <div className={`pd-guidecol is-${kind}`}>
      {items.map((x) => (
        <article key={x} className="pd-guide">
          <b className="pd-guide__label">
            <Icon name={kind === 'do' ? 'check' : 'x'} size={14} />
            {kind === 'do' ? t.do : t.dont}
          </b>
          <p className="pd-guide__text">{x}</p>
        </article>
      ))}
    </div>
  );
};

/** Variants as rows, states as columns, every cell the component itself. */
const VariantTable = ({ component, grid }: { component: string; grid: Grid }) => (
  <div className="pd-vgrid">
    <table className="pd-vgrid__table">
      <thead>
        <tr>
          <th scope="col" className="pd-vgrid__corner" />
          {grid.states.map((s) => (
            <th key={s} scope="col" className="pd-vgrid__col">
              {s}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {grid.rows.map((r) => (
          <tr key={r.name}>
            <th scope="row" className="pd-vgrid__row">
              <b>{r.name}</b>
              {r.note && <small>{r.note}</small>}
            </th>
            {r.cells.map((v, i) => (
              <td key={grid.states[i]} className="pd-vgrid__cell" style={{ background: stageBackground(v) }}>
                {v ? <Live c={component} v={v} /> : <span className="pd-muted">—</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** A component with no states: its variants as tiles. */
const VariantTiles = ({ component, grid }: { component: string; grid: Grid }) => (
  <div className="pd-variants">
    {grid.rows.map((r) => {
      const v = r.cells[0]!;

      return (
        <figure key={r.name} className="pd-variant">
          <figcaption>
            <b>{r.name}</b>
            {r.note && <small>{r.note}</small>}
          </figcaption>
          <div className="pd-variant__stage" style={{ background: stageBackground(v) }}>
            <Live c={component} v={v} />
          </div>
        </figure>
      );
    })}
  </div>
);

const Chip = ({ name }: { name: string }) => (
  <a className="pd-chip" href={dsHash(name)}>
    <b>{name}</b>
  </a>
);

// ---- tokens

const TokenGroup = ({ group }: { group: string }) => {
  const { report } = useViewer().ds;
  const t = useT();
  const list = report.tokens[group] ?? [];
  const all = new Map(
    Object.values(report.tokens)
      .flat()
      .map((x) => [x.name, x]),
  );
  const known = (TOKEN_GROUPS as readonly string[]).includes(group);

  return (
    <>
      <header className="pd-ds__head">
        <div className="pd-ds__title">
          <h1>{t.groups[group] ?? group}</h1>
          <span className="pd-pill">{group === 'type' ? t.stylesCount(list.length) : t.tokensCount(list.length)}</span>
        </div>
        <p className="pd-lead">{t.tokenIntro}</p>
      </header>
      {group === 'color' ? (
        <Swatches list={list} all={all} />
      ) : group === 'type' ? (
        <TypeSpecimen list={list} fonts={new Map((report.tokens.font ?? []).map((x) => [x.name, x]))} />
      ) : (
        <div className={`pd-tokentable pd-tokentable--${known ? group : 'other'}`}>
          {list.map((tok) => (
            <div key={tok.name} className="pd-tokenrow">
              <span className="pd-tokenrow__preview">
                <TokenPreview group={group} token={tok} />
              </span>
              <span className="pd-tokenrow__name">
                <b>{tok.name}</b>
                <code>{tok.value}</code>
              </span>
              <span className="pd-tokenrow__usage">
                {tok.usage ? <span>{tok.usage}</span> : <span className="pd-warn">{t.noUsage}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

/** Colours as swatches: the colour itself, then its name, value, what it is for and, for text colours, its contrast. */
const Swatches = ({ list, all }: { list: Token[]; all: Map<string, Token> }) => {
  const t = useT();

  return (
    <div className="pd-swatches">
      {list.map((tok) => (
        <article key={tok.name} className="pd-swatch">
          <span className="pd-swatch__chip">
            <i style={{ background: `var(--${tok.name})` }} />
          </span>
          <div className="pd-swatch__body">
            <code className="pd-swatch__name">{tok.name}</code>
            <code className="pd-swatch__value" title={tok.value}>
              {tok.value}
            </code>
            {tok.usage ? (
              <p className="pd-swatch__usage">{tok.usage}</p>
            ) : (
              <p className="pd-swatch__usage pd-warn">{t.noUsage}</p>
            )}
            {contrastNotes(tok, all).map((n) => (
              <ContrastLine key={n.on} token={tok} note={n} bg={all.get(n.on)} />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
};

const ContrastLine = ({ token, note, bg }: { token: Token; note: ContrastNote; bg?: Token }) => {
  const t = useT();

  return (
    <span className={`pd-contrast${note.level === 'fail' ? ' is-fail' : note.level === null ? ' is-unknown' : ''}`}>
      {note.ratio !== null && bg && (
        <i
          className="pd-contrast__aa"
          style={{ background: bg.value, color: token.value }}
          title={`${token.name} ${t.contrastOn} ${note.on}`}
        >
          Aa
        </i>
      )}
      {note.ratio !== null ? `${note.ratio.toFixed(1)}:1 ` : ''}
      {t.contrastOn} {note.on}
      {' · '}
      {note.level === 'fail' ? t.contrastFail : (note.level ?? t.notMeasured)}
    </span>
  );
};

/** Typography: the typeface as a specimen, then each style as a line of text with its numbers. */
const TypeSpecimen = ({ list, fonts }: { list: Token[]; fonts: Map<string, Token> }) => {
  const t = useT();
  const styles = list.map((tok) => parseTypeStyle(tok.value, fonts));
  const face = [...fonts.values()][0];
  const family = face ? `var(--${face.name})` : undefined;
  const name = styles.find(Boolean)?.family;
  const weights = usedWeights(styles);

  return (
    <>
      {name && (
        <section className="pd-specimen" aria-label={t.typeface}>
          <span className="pd-specimen__aa" style={{ fontFamily: family ?? name }} aria-hidden="true">
            Aa
          </span>
          <div className="pd-specimen__text" style={{ fontFamily: family ?? name }}>
            <b>{name}</b>
            <span>{t.specimenUpper}</span>
            <span>{t.specimenLower}</span>
            {weights.length > 0 && <small>{weights.join(' · ')}</small>}
          </div>
        </section>
      )}
      <div className="pd-typestyles">
        {list.map((tok, i) => (
          <div key={tok.name} className="pd-typestyle">
            <span className="pd-typestyle__sample" style={{ font: `var(--${tok.name})` }}>
              {t.specimenSentence}
            </span>
            <span className="pd-typestyle__info">
              <code>{tok.name}</code>
              <small>{styles[i] ? describeTypeStyle(styles[i]!) : tok.value}</small>
              {tok.usage ? <span>{tok.usage}</span> : <span className="pd-warn">{t.noUsage}</span>}
            </span>
          </div>
        ))}
      </div>
    </>
  );
};

const isDuration = (v: string) => /^\d*\.?\d+m?s$/.test(v.trim());

const TokenPreview = ({ group, token }: { group: string; token: Token }) => {
  const t = useT();
  const v = `var(--${token.name})`;

  switch (group) {
    case 'font':
      return (
        <span className="pd-type-sample" style={{ fontFamily: v, fontSize: 28 }}>
          Aa Bb 123
        </span>
      );
    case 'space':
      return <span className="pd-space-bar" style={{ width: v }} />;
    case 'radius':
      return <span className="pd-radius-box" style={{ borderRadius: v }} />;
    case 'shadow':
      return <span className="pd-shadow-box" style={{ boxShadow: v }} />;
    case 'motion':
      return (
        <span className="pd-motion" title={t.hoverToPlay}>
          <i style={isDuration(token.value) ? { transitionDuration: v } : { transitionTimingFunction: v }} />
        </span>
      );
    default:
      return null;
  }
};
