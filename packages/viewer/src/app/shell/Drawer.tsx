import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { boardFeatures, flowStatusId, screenName, statusOf } from '@uncool-pro/orbito-core';
import type { Flow, Page } from '@uncool-pro/orbito-core';

import { useT } from '../../i18n';
import { recall, remember } from '../../remembered';
import { canEditSettings, useSettings } from '../../settings';
import { useStatuses } from '../../status';
import { useViewer } from '../context';
import { canvasHash, canvasOf, dsHash, go, lastCanvasHash, openScreen, pickScreen, SETTINGS_HASH } from '../routes';
import type { Mode } from '../routes';
import { useSeat, useShell } from './state';
import { Icon } from '../icons';
import { ModelCapsule } from '../ModelPower';
import { catalogPages, groupTitle, pageGroups } from '../../ds/model';

/** The two tabs are the two places of the tool: the project (board, flows, prototype) and the design-system catalog. A tab
 * opens its place, not only its tree: Design system opens the catalog, Project leads back to the board or flows you left. */
export const Drawer = ({
  mode,
  page,
  flowKey,
  dsSection,
}: {
  mode: Mode;
  page?: Page;
  flowKey?: string;
  dsSection?: string;
}) => {
  const t = useT();
  const seat = useSeat();
  const { team } = useViewer();
  const tab = mode === 'ds' ? 'ds' : 'project';
  const setTab = (to: 'project' | 'ds') => {
    if (to === tab) return;
    go(to === 'ds' ? dsHash() : lastCanvasHash());
  };

  return (
    <aside className="pd-drawer" data-pd-ui>
      {/* a seat that shows only the pages (the rapid mode) has no design-system tab: the catalog is not where its people work;
          reached anyway (the health pill), the tabs are there to lead back */}
      {(seat.drawer === 'trees' || mode === 'ds') && (
        <div className="pd-drawer__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'project'}
            className={tab === 'project' ? 'is-on' : ''}
            onClick={() => setTab('project')}
          >
            {t.projectTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ds'}
            className={tab === 'ds' ? 'is-on' : ''}
            onClick={() => setTab('ds')}
          >
            {t.designSystem}
          </button>
        </div>
      )}
      <div className={tab === 'project' ? 'pd-drawer__body pd-drawer__body--project' : 'pd-drawer__body'}>
        {tab === 'project' ? <ProjectTree mode={mode} page={page} flowKey={flowKey} /> : <DsTree section={dsSection} />}
      </div>
      {/* the last entries of the panel, always: what is not about a screen or a feature lives here. The satellites screen
          is a screen of its own (the link opens it, it has its own way back); the switch beside it is the model mode, kept
          on this computer */}
      <div className="pd-drawer__foot">
        <ModelCapsule showSwitch={!!team || canEditSettings()} />
        <a className={`pd-drawer__settings${mode === 'settings' ? ' is-on' : ''}`} href={SETTINGS_HASH}>
          <Icon name="sliders-horizontal" size={16} />
          {t.settings}
        </a>
      </div>
    </aside>
  );
};

/** One disclosure icon for every level of the tree: a chevron that turns down when the level is open. */
const Chevron = ({ open, label, onClick }: { open: boolean; label: string; onClick: () => void }) => (
  <button
    type="button"
    className={`pd-tree__chevron${open ? ' is-open' : ''}`}
    aria-expanded={open}
    aria-label={label}
    onClick={onClick}
  >
    <Icon name="chevron-right" size={16} />
  </button>
);

const BranchIcon = () => <Icon name="git-branch" size={14} className="pd-tree__icon" />;

/**
 * The project, as in Figma: a small list of the pages on top (it scrolls on its own when there are many), and under it
 * the features of the page you are on, each opening into its screens. Every row has the same shape: a chevron (or its
 * space), the name first, the code small and grey after it. A feature shows its path as the line of the flows legend and
 * its status as the only dot. A page's name shows the whole page; a feature shows only that feature, and a second click
 * on it the whole page again. The features are the board's: flows that share a screen are one feature, its flows nested
 * under its name (`boardFeatures`, the same grouping that draws one field per feature).
 */
/** One page row (32 px) and the 1 px between rows. */
const PAGE_ROW = 33;
const PAGES_HEIGHT = 'pd.pagesHeight';

/**
 * The height of the pages list: five and a half rows by default (the cut row says it scrolls), dragged by its bottom
 * edge or set with the arrow keys on it, from two rows to all of them. Remembered on this computer.
 */
const usePagesHeight = (count: number) => {
  const [height, setHeight] = useState<number | null>(() => {
    const saved = Number(recall(PAGES_HEIGHT));

    return saved > 0 ? saved : null;
  });
  const set = (h: number) => {
    // n rows are n × 32 px and n − 1 gaps
    const next = Math.round(Math.min(Math.max(count, 2) * PAGE_ROW - 1, Math.max(2 * PAGE_ROW - 1, h)));

    setHeight(next);
    remember(PAGES_HEIGHT, String(next));
  };

  return [height, set] as const;
};

const ProjectTree = ({ mode, page, flowKey }: { mode: Mode; page?: Page; flowKey?: string }) => {
  const { project, screens: byId, changes } = useViewer();
  const { selected, select, changeView, versionChoices } = useShell();
  const statuses = useStatuses();
  const { team } = useSettings();
  const t = useT();
  const base = canvasOf(mode);
  const [pagesHeight, setPagesHeight] = usePagesHeight(project.pages.length);
  const pagesList = useRef<HTMLUListElement>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);
  const listHeight = () => pagesList.current?.getBoundingClientRect().height ?? 0;
  // the handle tells assistive technology how many pages the list shows, of how many
  const visiblePages = pagesHeight
    ? Math.min(project.pages.length, Math.round((pagesHeight + 1) / PAGE_ROW))
    : project.pages.length;
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(flowKey ? [flowKey] : page?.flows.slice(0, 2).map((f) => f.key)),
  );
  // the features as the board draws them, in the view it shows (a changed screen stands in the place of the one it replaces)
  const inView = useMemo(() => changes.view(changeView, versionChoices), [changes, changeView, versionChoices]);
  const featuresOf = useCallback(
    (p: Page) =>
      boardFeatures({
        pages: project.pages,
        page: { ...p, flows: inView.flows(p.flows) },
        screens: byId,
        viewports: project.viewports,
        links: null,
      }),
    [project, inView, byId],
  );
  const groups = useMemo(() => {
    if (!page) return [];
    const byKey = new Map(page.flows.map((f) => [f.key, f]));
    const out = featuresOf(page).map((g) => ({ ...g, flows: g.flows.flatMap((k) => byKey.get(k) ?? []) }));
    const placed = new Set(out.flatMap((g) => g.flows.map((f) => f.key)));

    // a flow with no screen left still has its row, as its own feature
    for (const f of page.flows) if (!placed.has(f.key)) out.push({ key: f.key, name: f.name, flows: [f] });

    return out;
  }, [page, featuresOf]);
  const featureCount = useMemo(
    () => new Map(project.pages.map((p) => [p.key, featuresOf(p).length])),
    [project, featuresOf],
  );
  const toggle = (key: string) =>
    setOpen((o) => (o.has(key) ? new Set([...o].filter((k) => k !== key)) : new Set([...o, key])));

  useEffect(() => {
    if (flowKey) setOpen((o) => new Set([...o, flowKey]));
  }, [flowKey]);

  // one highlight at a time: a selected screen that shows in the tree is the highlight, not its feature as well
  const selectedShown =
    !!selected &&
    !!page?.flows.some(
      (f) =>
        open.has(f.key) &&
        (f.screens.includes(selected) || (f.versions ?? []).some((v) => v.screens.some((vs) => vs.id === selected))),
    );

  const row = (id: string, extra?: string) => {
    const s = byId.get(id);

    if (!s) return null;

    return (
      <li key={`${extra ?? ''}${id}`}>
        <button
          type="button"
          className={`pd-tree__row pd-tree__screen${selected === id ? ' is-on' : ''}`}
          onClick={() => pickScreen(mode, id, select)}
          onDoubleClick={() => openScreen(id)}
          title={s.title}
        >
          <span className="pd-tree__name">{screenName(s)}</span>
          {s.code && <small className="pd-tree__code">{s.code}</small>}
        </button>
      </li>
    );
  };

  /** A flow with its screens and versions; a feature's main flow also lists the flows that branch off it. */
  const flowItem = (f: Flow, page: Page, branches: Flow[] = []) => {
    const isOpen = open.has(f.key);
    const st = statusOf(statuses, flowStatusId(page.key, f.key)).status;
    const on = flowKey === f.key;

    return (
      <li key={f.key}>
        <div className="pd-tree__line">
          <Chevron open={isOpen} label={isOpen ? t.collapse : t.expand} onClick={() => toggle(f.key)} />
          <a
            className={`pd-tree__row pd-tree__flow${on && !selectedShown ? ' is-on' : ''}`}
            href={on ? canvasHash(base, page.key) : canvasHash(base, page.key, f.key)}
            title={on ? `${f.name} · ${t.backToPage}` : f.name}
          >
            <span className="pd-tree__name">{f.name}</span>
            <small className="pd-tree__code">{f.key}</small>
            {team.workStatus && st && <i className={`pd-dot pd-status--${st}`} title={t.statusLabels[st]} />}
          </a>
        </div>
        {isOpen && (
          <ul className="pd-tree__level pd-tree__level--nested">
            {f.screens.map((id, i) => row(id, `${f.key}${i}`))}
            {(f.versions ?? []).map((v) => (
              <li key={v.key} className="pd-tree__version">
                <div className="pd-tree__row pd-tree__vlabel">
                  <BranchIcon />
                  <span className="pd-tree__name">{v.name}</span>
                  <small className="pd-tree__state">{v.state}</small>
                </div>
                <ul className="pd-tree__level pd-tree__level--nested">
                  {v.screens.map((vs) => row(vs.id, `${f.key}/${v.key}`))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {branches.length > 0 && (
          <ul className="pd-tree__level pd-tree__level--nested pd-tree__branches">
            {branches.map((b) => flowItem(b, page))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      <nav className="pd-pages" aria-label={t.pages}>
        <h4>{t.pages}</h4>
        <ul
          className="pd-pages__list"
          ref={pagesList}
          style={pagesHeight ? { maxHeight: `min(${pagesHeight}px, 50vh)` } : undefined}
        >
          {project.pages.map((p) => {
            const current = p.key === page?.key;

            return (
              <li key={p.key}>
                <a
                  className={`pd-pages__page${current ? ' is-on' : ''}`}
                  href={canvasHash(base, p.key)}
                  aria-current={current ? 'page' : undefined}
                >
                  <span className="pd-tree__name">{p.name}</span>
                  <small className="pd-tree__code">{featureCount.get(p.key) ?? p.flows.length}</small>
                </a>
              </li>
            );
          })}
        </ul>
        {project.pages.length > 2 && (
          // biome-ignore lint/a11y/useSemanticElements: a handle moved with the pointer and the arrow keys, which <hr> cannot be
          <div
            className="pd-pages__grip"
            role="separator"
            aria-orientation="horizontal"
            aria-valuemin={2}
            aria-valuemax={project.pages.length}
            aria-valuenow={visiblePages}
            aria-label={t.resizePages}
            title={t.resizePages}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { y: e.clientY, h: listHeight() };
            }}
            onPointerMove={(e) => {
              if (drag.current) setPagesHeight(drag.current.h + e.clientY - drag.current.y);
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
              e.preventDefault();
              setPagesHeight(listHeight() + (e.key === 'ArrowDown' ? PAGE_ROW : -PAGE_ROW));
            }}
          />
        )}
      </nav>
      {page && (
        <nav className="pd-tree" aria-label={t.features}>
          <h4>{t.features}</h4>
          <ul className="pd-tree__level">
            {/* the features as declared, as the board draws them: each happy flow, with the flows that branch off it */}
            {groups.map((g) => {
              const main = g.flows.find((f) => f.key === g.key) ?? g.flows[0]!;

              return flowItem(
                main,
                page,
                g.flows.filter((f) => f !== main),
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
};

/**
 * One section of the design-system tree (components, templates, foundations) under a heading that folds it. Folded or
 * open is remembered on this computer; a section opens by itself when you arrive on one of its pages, and a click folds it
 * there too.
 */
const DsSection = ({
  id,
  heading,
  count,
  closed = false,
  here = false,
  children,
}: {
  id: string;
  heading: string;
  count: number;
  closed?: boolean;
  here?: boolean;
  children: ReactNode;
}) => {
  const key = `pd.dsTree.${id}`;
  const [open, setOpen] = useState(() => {
    const saved = recall(key);

    return saved === null ? !closed : saved === 'open';
  });
  // a section opens by itself when you arrive on one of its pages; after that a click folds it like any other
  useEffect(() => {
    if (here) setOpen(true);
  }, [here]);

  if (!count) return null;
  return (
    <div className="pd-tree__section">
      <button
        type="button"
        className={`pd-tree__heading${open ? ' is-open' : ''}`}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          remember(key, open ? 'closed' : 'open');
        }}
      >
        <Icon name="chevron-right" size={14} />
        {heading}
        <small>{count}</small>
      </button>
      {open && children}
    </div>
  );
};

/**
 * The pages of one part of the catalog's left panel. Where the docs give groups (`group: 'Buttons'`), the components are
 * listed under them, like the pages of a design tool's library, and those with none under Other; a library with no
 * groups is one list by name with no headings, as it always was.
 */
const ComponentPages = ({
  components,
  section,
  hasIssues,
}: {
  components: readonly { name: string; group?: string }[];
  section?: string;
  hasIssues: (name: string) => boolean;
}) => {
  const t = useT();
  const groups = pageGroups(components);
  const grouped = groups.some((g) => g.group !== null);

  const item = (c: { name: string }) => (
    <a key={c.name} className={`pd-tree__item${section === c.name ? ' is-on' : ''}`} href={dsHash(c.name)}>
      {c.name}
      {hasIssues(c.name) && <i className="pd-dot pd-status--changes" />}
    </a>
  );

  if (!grouped) return groups.flatMap((g) => g.components.map(item));

  return groups.map((g) => {
    const heading = g.group ?? t.ungrouped;

    return (
      <div key={g.group ?? ''} className="pd-tree__group">
        <span className="pd-tree__grouphead">{heading}</span>
        {g.components.map(item)}
      </div>
    );
  });
};

const DsTree = ({ section }: { section?: string }) => {
  const { ds } = useViewer();
  const t = useT();
  const { report } = ds;
  const issuesOf = (name: string) => report.issues.some((i) => i.component === name && i.severity !== 'info');
  // the group a component's docs give, if any: the page of the library it is listed under
  const groupOf = new Map(ds.docs.map((d) => [d.component, d.group]));
  const pages = catalogPages(
    report.components.map((c) => ({ ...c, group: groupOf.get(c.name) })),
    Object.keys(report.tokens).filter((g) => report.tokens[g]?.length),
  );

  return (
    <nav className="pd-tree" aria-label={t.designSystem}>
      <a className={`pd-tree__item${!section ? ' is-on' : ''}`} href={dsHash()}>
        {t.overview}
      </a>
      <a className={`pd-tree__item${section === 'health' ? ' is-on' : ''}`} href={dsHash('health')}>
        {t.health}{' '}
        {report.counts.error + report.counts.warning > 0 ? (
          <span className="pd-count is-error">{report.counts.error + report.counts.warning}</span>
        ) : (
          <span className="pd-count is-ok">✓</span>
        )}
      </a>
      {/* the way a designer works: the components first, whole layouts apart, the foundations under them, folded */}
      <DsSection id="components" heading={t.components} count={pages.components.length}>
        <ComponentPages components={pages.components} section={section} hasIssues={issuesOf} />
      </DsSection>
      <DsSection id="templates" heading={t.templates} count={pages.templates.length}>
        <ComponentPages components={pages.templates} section={section} hasIssues={issuesOf} />
      </DsSection>
      <DsSection
        id="foundations"
        heading={t.foundations}
        count={pages.foundations.length}
        closed
        here={!!section?.startsWith('tokens/')}
      >
        {pages.foundations.map((g) => (
          <a
            key={g}
            className={`pd-tree__item${section === `tokens/${g}` ? ' is-on' : ''}`}
            href={dsHash(`tokens/${g}`)}
          >
            {groupTitle(t.groups, g)} <small>{report.tokens[g]?.length}</small>
          </a>
        ))}
      </DsSection>
    </nav>
  );
};
