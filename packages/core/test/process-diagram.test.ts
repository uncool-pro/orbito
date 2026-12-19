import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildDiagram } from '../src/diagram.ts';
import { checkDiagram } from '../src/diagram-check.ts';
import { processDiagramInput } from '../src/process-diagram.ts';
import { nextOf, parseProcessSteps, processGraph, processProgress } from '../src/process-graph.ts';

const satellites = join(__dirname, '../../../satellites');
/** Every process skill Orbito ships, in whichever satellite brings it: its name → its folder. */
const processDirs = new Map(
  readdirSync(satellites).flatMap((sat) => {
    const dir = join(satellites, sat, 'skills');

    return existsSync(dir)
      ? readdirSync(dir)
          .filter((d) => d.startsWith('process-'))
          .map((d) => [d, join(dir, d)] as const)
      : [];
  }),
);
const table = (rows: string[]) =>
  ['| # | Step | Role | Skill | Output | Gate | Next |', '|---|---|---|---|---|---|---|', ...rows].join('\n');

// a process with a choice: works first (4, 5) or looks first (6), both meet again at 7
const branching = table([
  '| 1 | Kickoff | orbito | project-kickoff | plan | person confirms | |',
  '| 2 | Scope | ux-designer | prototype-scope | scope | — | |',
  '| 3 | Pick the road | orbito | — | — | **person picks** | works first → 4; looks first → 6 |',
  '| 4 | Screens (lo-fi) | ux-designer | wireframes | screens | UX audit ↺ 4 | |',
  '| 5 | Look and feel | ui-designer | look-and-feel | variants | — | → 7 |',
  '| 6 | Cross-section in three looks | ui-designer | look-and-feel | variants | **person picks** | |',
  '| 7 | Build the rest | ux-designer | wireframes | screens | — | end |',
]);

describe('the Next column', () => {
  it('reads one road, the end and a choice', () => {
    expect(nextOf('')).toEqual({});
    expect(nextOf('—')).toEqual({});
    expect(nextOf('end')).toEqual({ next: [{ to: 'end' }] });
    expect(nextOf('→ 10')).toEqual({ next: [{ to: '10' }] });
    expect(nextOf('a -> 3a; b → end')).toEqual({
      next: [
        { to: '3a', label: 'a' },
        { to: 'end', label: 'b' },
      ],
    });
    expect(nextOf('one → 4<br>two → 6').next).toHaveLength(2);
  });

  it('refuses a road without a name in a choice, twice the same place, and nonsense', () => {
    expect(nextOf('→ 4; looks first → 6').error).toMatch(/needs a name/);
    expect(nextOf('a → 4; b → 4').error).toMatch(/same place/);
    expect(nextOf('somewhere').error).toMatch(/not a road/);
  });

  it('turns a choice into labelled edges and lets a road skip rows', () => {
    const { steps, errors } = parseProcessSteps(branching);

    expect(errors).toEqual([]);
    const edges = processGraph(steps).edges.map(
      (e) => `${e.from}>${e.to}${e.label ? `:${e.label}` : ''}${e.kind ? ':loop' : ''}`,
    );

    expect(edges).toEqual(['1>2', '2>3', '3>4:works first', '3>6:looks first', '4>5', '5>7', '6>7', '4>4:loop']);
    expect(processGraph(steps).edges.filter((e) => e.choice)).toHaveLength(2);
  });

  it('reports a road to nowhere and a step no road reaches', () => {
    const bad = table([
      '| 1 | A | orbito | — | — | — | → 3 |',
      '| 2 | B | orbito | — | — | — | |',
      '| 3 | C | orbito | — | — | — | → 9 |',
    ]);
    const { errors } = parseProcessSteps(bad);

    expect(errors).toContain('Step 3, Next: 9 is not a step of this process.');
    expect(errors).toContain('Step 2 cannot be reached: no road leads to it.');
  });

  it('refuses a choice on a step that runs side by side', () => {
    const bad = table([
      '| 1 | A | orbito | — | — | — | |',
      '| 2a | B | orbito | — | — | — | a → 1; b → 3 |',
      '| 2b | C | orbito | — | — | — | |',
      '| 3 | D | orbito | — | — | — | |',
    ]);

    expect(parseProcessSteps(bad).errors).toContain(
      'Step 2a runs side by side with others: it cannot choose where to go.',
    );
  });
});

describe('progress through a choice', () => {
  it('reads the road taken and leaving the process', () => {
    const graph = processGraph(parseProcessSteps(branching).steps);
    const md = [
      '## Process progress',
      'Process: process-rapid-prototype',
      '- 1: done',
      '- 3: done → 6 — the client wants to see the look first',
      '- 6: current',
      'Off the process: a pitch deck first',
    ].join('\n');
    const p = processProgress(graph, md);

    expect(p.errors).toEqual([]);
    expect(p.steps['3']).toEqual({ status: 'done', took: '6', note: 'the client wants to see the look first' });
    expect(p.current).toBe('6');
    expect(p.off).toBe('a pitch deck first');
    expect(processProgress(graph, '## Process progress\n- 3: done → 9').errors).toEqual([
      'Step 3: → 9 is not a step of this process.',
    ]);
  });
});

describe('a process drawn as a flows diagram', () => {
  it('puts the default road in the main row and the other road on a branch that rejoins', () => {
    const graph = processGraph(parseProcessSteps(branching).steps);
    const input = processDiagramInput(graph, 'Rapid Prototype');

    expect(input.main).toEqual(['1', '2', '3', '4', '5', '7']);
    expect(input.flows.slice(1).map((f) => [f.name, f.screens])).toEqual([['looks first', ['3', '6', '7']]]);
    expect(input.nameOf('6')).toBe('6. Cross-section in three looks');
    expect(input.links!['3']!.map((h) => [h.to, h.label])).toEqual([
      ['4', 'works first'],
      ['6', 'looks first'],
    ]);
  });

  it('draws it readably: every step once, no overlaps', () => {
    const graph = processGraph(parseProcessSteps(branching).steps);
    const d = buildDiagram(processDiagramInput(graph, 'Rapid Prototype'), {
      level: 'feature',
      show: { states: true, loops: true, errors: true, other: true },
    });

    expect(
      d.nodes
        .filter((n) => !n.ref)
        .map((n) => n.screen)
        .sort(),
    ).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(checkDiagram(d)).toEqual([]);
  });

  it('names a road back by its road, else by its gate', () => {
    const table = [
      '## Steps',
      '| # | Step | Role | Skill | Output | Gate | Next |',
      '|---|---|---|---|---|---|---|',
      '| 1 | Plan | orbito | — | a plan | — | |',
      '| 2 | Build | ux-designer | wireframes | screens | — | |',
      '| 3 | Check | design-auditor | ux-audit | findings | audit clean ↺ 2 | |',
      '| 4 | Show | orbito | — | the walk-through | **person decides** | ship → end; redo → 2 |',
    ].join('\n');
    const input = processDiagramInput(processGraph(parseProcessSteps(table).steps), 'Named');
    const labels = Object.values(input.links ?? {})
      .flat()
      .map((h) => h.label);

    expect(labels).toContain('↺ redo');
    expect(labels).toContain('↺ audit clean');
  });

  it('draws every real process skill readably', () => {
    for (const [dir, path] of processDirs) {
      const { steps } = parseProcessSteps(readFileSync(join(path, 'SKILL.md'), 'utf8'));
      const input = processDiagramInput(processGraph(steps), dir);
      const d = buildDiagram(input, {
        level: 'feature',
        show: { states: true, loops: true, errors: true, other: true },
      });

      expect(d.nodes.filter((n) => !n.ref)).toHaveLength(steps.length);
      expect(checkDiagram(d), dir).toEqual([]);
    }
  });
});
