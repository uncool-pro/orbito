import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { gateOf, parseProcessSteps, processGraph, processProgress, progressBelongsTo } from '../src/process-graph.ts';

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
const real = (name: string) => readFileSync(join(processDirs.get(`process-${name}`)!, 'SKILL.md'), 'utf8');
const table = (rows: string[]) =>
  ['| # | Step | Role | Skill | Output | Gate |', '|---|---|---|---|---|---|', ...rows].join('\n');

describe('parseProcessSteps on the real process skills', () => {
  const counts: Record<string, number> = {
    'new-product': 13,
    redesign: 11,
    'rapid-prototype': 13,
    'landing-page': 11,
  };

  it('finds every process skill', () => {
    const found = [...processDirs.keys()];

    expect(found.map((d) => d.slice(8)).sort()).toEqual(Object.keys(counts).sort());
  });

  for (const [name, count] of Object.entries(counts)) {
    it(`reads process-${name} without errors`, () => {
      const { steps, errors } = parseProcessSteps(real(name));

      expect(errors).toEqual([]);
      expect(steps).toHaveLength(count);
      expect(steps.map((s) => s.n)).toEqual(steps.map((_, i) => String(i + 1)));
      for (const s of steps) {
        expect(s.title).not.toMatch(/[`*]/);
        expect(s.output).not.toMatch(/[`*]/);
        expect(s.role).toMatch(/^[a-z-]+$/);
      }
      const graph = processGraph(steps);

      // a process without choices is a row: each step leads to the next
      if (!steps.some((s) => s.next)) expect(graph.edges.filter((e) => e.kind !== 'loop')).toHaveLength(count - 1);
    });
  }

  it('reads step 6 of the new product process in full', () => {
    const step = parseProcessSteps(real('new-product')).steps[5]!;

    expect(step).toEqual({
      id: '6',
      n: '6',
      title: 'Review with the client',
      role: 'orbito',
      skills: ['design-decisions'],
      output: 'an approved version of the flows',
      gate: { text: 'client and product manager approve', kind: 'person' },
    });
  });

  it('keeps the commas inside an output and the dash of an empty gate', () => {
    const steps = parseProcessSteps(real('new-product')).steps;

    expect(steps[8]!.output).toBe('tokens, components, docs; check:ds clean');
    expect(steps[9]!.gate).toBeUndefined();
  });

  it('reads the choices of the rapid prototype: which comes first, a look on top, where the three looks lead', () => {
    const steps = parseProcessSteps(real('rapid-prototype')).steps;
    const roads = steps.filter((s) => s.next).map((s) => [s.n, s.next!.map((r) => r.to)]);

    expect(roads).toEqual([
      ['3', ['4', '9']],
      ['8', ['12', '9', '11']],
      ['10', ['4', '11']],
      ['13', ['end']],
    ]);
    expect(steps[2]!.next![0]!.label).toBe('how it works first');
    expect(steps[0]!.skills).toEqual(['process-rapid-prototype']);
  });

  it('takes only the Steps table of the landing page, not its funnel template', () => {
    const { steps } = parseProcessSteps(real('landing-page'));

    expect(steps[0]!.title).toBe('Brief');
    expect(steps.some((s) => s.title.includes('Visitor'))).toBe(false);
  });

  it('draws one lane per role, in the order they first appear', () => {
    const graph = processGraph(parseProcessSteps(real('new-product')).steps);

    expect(graph.lanes.map((l) => l.id)).toEqual([
      'orbito',
      'ux-designer',
      'ui-designer',
      'design-auditor',
      'synthetic-user',
    ]);
  });
});

describe('gateOf', () => {
  it('reads who decides, conservatively', () => {
    expect(gateOf('—')).toBeUndefined();
    expect(gateOf('')).toBeUndefined();
    expect(gateOf('person confirms the plan')?.kind).toBe('person');
    expect(gateOf('**person picks a direction**, agrees to remove the others')?.kind).toBe('person');
    expect(gateOf('findings decided (`design-decisions`)')?.kind).toBe('person');
    expect(gateOf('UX audit; gaps listed for the person and the product manager')?.kind).toBe('check');
    expect(gateOf('`check:ds` clean')).toEqual({ text: 'check:ds clean', kind: 'check' });
    expect(gateOf('stories ready (definition of ready)')?.kind).toBe('check');
  });
});

describe('parseProcessSteps edge cases', () => {
  it('says so when there is no process table', () => {
    expect(parseProcessSteps('# x\n| # | Section |\n|---|---|\n| 1 | a |').errors[0]).toMatch(/No process table/);
  });

  it('turns 3a / 3b into one parallel group that fans out and joins, with the gate on the leaving edge', () => {
    const { steps, errors } = parseProcessSteps(
      table([
        '| 1 | Brief | orbito | a | x | **person approves** |',
        '| 2a | Copy | ux-designer | b | y | UX audit |',
        '| 2b | Look | UI Designer | c, `d` | z | — |',
        '| 3 | Ship | orbito | — | — | — |',
      ]),
    );

    expect(errors).toEqual([]);
    expect(steps.map((s) => s.parallelGroup)).toEqual([undefined, '2', '2', undefined]);
    expect(steps[2]!.role).toBe('ui-designer');
    expect(steps[2]!.skills).toEqual(['c', 'd']);
    expect(steps[3]!.skills).toEqual([]);
    expect(steps[3]!.output).toBe('');

    const graph = processGraph(steps);

    expect(graph.edges).toEqual([
      { from: '1', to: '2a', gate: { text: 'person approves', kind: 'person' } },
      { from: '1', to: '2b', gate: { text: 'person approves', kind: 'person' } },
      { from: '2a', to: '3', gate: { text: 'UX audit', kind: 'check' } },
      { from: '2b', to: '3' },
    ]);
  });

  it('reports a duplicate, a bad number and a split group, and keeps the good rows', () => {
    const { steps, errors } = parseProcessSteps(
      table([
        '| 1 | A | r | s | o | — |',
        '| 1 | B | r | s | o | — |',
        '| x | C | r | s | o | — |',
        '| 2a | D | r | s | o | — |',
        '| 3 | E | r | s | o | — |',
        '| 2b | F | r | s | o | — |',
      ]),
    );

    expect(steps.map((s) => s.id)).toEqual(['1', '2a', '3', '2b']);
    expect(errors).toHaveLength(3);
  });

  it('keeps a pipe inside backticks, strips links and bold', () => {
    const { steps } = parseProcessSteps(table(['| 1 | **Go** [now](http://x) | r | s | `a | b` | — |']));

    expect(steps[0]!.title).toBe('Go now');
    expect(steps[0]!.output).toBe('a | b');
  });

  it('works with CRLF and with an empty graph', () => {
    const { steps } = parseProcessSteps(table(['| 1 | A | r | s | o | — |']).replace(/\n/g, '\r\n'));

    expect(steps).toHaveLength(1);
    expect(processGraph([])).toEqual({ nodes: [], edges: [], lanes: [] });
  });

  it('reports a missing column', () => {
    expect(parseProcessSteps('| # | Step | Role |\n|---|---|---|\n| 1 | A | r |').errors[0]).toMatch(/Skill/);
  });
});

describe('loop marker in the Gate cell', () => {
  const rows = (gate: string) =>
    table([
      '| 1 | A | r | s | o | — |',
      '| 2 | B | r | s | o | — |',
      `| 3 | C | r | s | o | ${gate} |`,
      '| 4 | D | r | s | o | — |',
    ]);

  it('reads the target, leaves it out of the gate text and adds a back edge', () => {
    const { steps, errors } = parseProcessSteps(rows('audit clean ↺ 2'));

    expect(errors).toEqual([]);
    expect(steps[2]!.loopTo).toBe('2');
    expect(steps[2]!.gate).toEqual({ text: 'audit clean', kind: 'check' });
    const edges = processGraph(steps).edges;

    expect(edges).toHaveLength(4);
    expect(edges.at(-1)).toEqual({ from: '3', to: '2', gate: { text: 'audit clean', kind: 'check' }, kind: 'loop' });
    expect(edges.slice(0, 3).every((e) => !e.kind)).toBe(true);
  });

  it('allows a loop to the step itself and to a bold gate', () => {
    expect(parseProcessSteps(rows('**person approves** ↺ 3')).errors).toEqual([]);
    expect(parseProcessSteps(rows('**person approves** ↺ 3')).steps[2]!.gate?.kind).toBe('person');
  });

  it('reports a forward target, an unknown step and two markers, without throwing', () => {
    expect(parseProcessSteps(rows('x ↺ 4')).errors[0]).toMatch(/earlier step/);
    expect(parseProcessSteps(rows('x ↺ 9')).errors[0]).toMatch(/not a step/);
    expect(parseProcessSteps(rows('x ↺ 1 ↺ 2')).errors[0]).toMatch(/more than one/);
    expect(parseProcessSteps(rows('↺ 1 x')).errors[0]).toMatch(/must end the gate/);
    expect(parseProcessSteps(rows('x ↺ 4')).steps[2]!.loopTo).toBeUndefined();
  });

  it('is used by the rapid prototype: the audit loop goes back from step 7 to step 6', () => {
    const { steps, errors } = parseProcessSteps(real('rapid-prototype'));

    expect(errors).toEqual([]);
    expect(steps.filter((s) => s.loopTo).map((s) => [s.n, s.loopTo])).toEqual([['7', '6']]);
    expect(steps[6]!.gate?.text).toBe('audit clean');
  });
});

describe('processProgress', () => {
  const graph = processGraph(parseProcessSteps(real('new-product')).steps);
  const md = [
    '# Design process',
    '## Process progress',
    '- 1: done — approved by Anna, 2026-12-01',
    '- 2: done',
    '- 3: current',
    '- 5: skipped - no wireframes this round',
    '',
    '## Decisions',
    '- 4: done',
  ].join('\n');

  it('reads the marker and leaves other sections alone', () => {
    const p = processProgress(graph, md);

    expect(p.tracked).toBe(true);
    expect(p.errors).toEqual([]);
    expect(p.current).toBe('3');
    expect(p.steps['1']).toEqual({ status: 'done', note: 'approved by Anna, 2026-12-01' });
    expect(p.steps['5']).toEqual({ status: 'skipped', note: 'no wireframes this round' });
    expect(p.steps['4']).toEqual({ status: 'todo' });
  });

  it('knows nothing without the section, and does not read the template phase table', () => {
    const p = processProgress(graph, '## Phase\n| 1 | Context | done | Anna |');

    expect(p.tracked).toBe(false);
    expect(p.current).toBeUndefined();
    expect(Object.values(p.steps).every((s) => s.status === 'todo')).toBe(true);
  });

  it('reports unknown steps, bad statuses and two current steps', () => {
    const bad = ['## Process progress', '- 99: done', '- 2: maybe', '- 1: current', '- 3: current', '- hello'];
    const p = processProgress(graph, bad.join('\n'));

    expect(p.errors).toHaveLength(4);
    expect(p.current).toBeUndefined();
  });

  it('reads which process the progress belongs to, and only shows it on that one', () => {
    const p = processProgress(graph, ['## Process progress', 'Process: process-new-product', '- 1: done'].join('\n'));

    expect(p.process).toBe('process-new-product');
    expect(p.errors).toEqual([]);
    expect(p.steps['1']!.status).toBe('done');
    expect(progressBelongsTo(p, 'process-new-product')).toBe(true);
    expect(progressBelongsTo(p, 'process-redesign')).toBe(false);
  });

  it('does not attach progress with no Process line, with the template placeholder, or with two processes', () => {
    const none = processProgress(graph, '## Process progress\n- 1: done');
    const placeholder = processProgress(graph, '## Process progress\nProcess: _not chosen yet_\n- 1: done');
    const two = processProgress(graph, '## Process progress\nProcess: process-a\nProcess: process-b\n- 1: done');

    expect(none.process).toBeUndefined();
    expect(progressBelongsTo(none, 'process-new-product')).toBe(false);
    expect(placeholder.process).toBeUndefined();
    expect(placeholder.errors).toEqual([]);
    expect(two.errors).toEqual(['The progress section names more than one process.']);
    expect(progressBelongsTo(processProgress(graph, 'no section'), 'process-new-product')).toBe(false);
  });
});
