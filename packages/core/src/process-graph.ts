/**
 * A process as a graph, drawn from data that already exists: the Steps table of a process skill
 * (`| # | Step | Role | Skill | Output | Gate |`) and, for progress, a small marker in `.orbito/process.md`.
 * Pure: markdown in, plain data out. `parseProcessSteps` is the one reader of the table: `parseSteps` in `team.ts`
 * (the skills map) is made from it.
 */

/**
 * Who has to say yes before the next step, read from the Gate cell conservatively:
 * - `none`: the cell is empty or a dash;
 * - `person`: the cell is written in bold (the skills' own way to mark a decision), or it says that the person, the
 *   client or the BA approves / confirms / picks / decides / says yes / accepts / publishes, or that findings are
 *   "decided" (`design-decisions`: the person has the final word);
 * - `check`: everything else (an audit, `check:ds` clean, "stories ready"): a check the team runs, no decision.
 */
export type GateKind = 'person' | 'check' | 'none';
export type ProcessGate = { text: string; kind: GateKind };

export type GraphStep = {
  /** Stable id inside a process: the number as written, lower case ("3", "3a"). */
  id: string;
  /** The number as written in the table. */
  n: string;
  title: string;
  /** The agent's name, normalised: lower case, words joined with "-" ("ux-designer"); empty for a dash. */
  role: string;
  /** Skill names (backticks, bold and links removed); empty for a dash. */
  skills: string[];
  output: string;
  gate?: ProcessGate;
  /** The title says the step is conditional ("(only if decided in step 2)", "(optional)"). */
  optional?: boolean;
  /** Steps numbered 3a, 3b share the group "3": they run side by side, between the steps around them. */
  parallelGroup?: string;
  /** The Gate cell ends with `↺ <step number>`: when the gate fails, work goes back to that step (an earlier one, or this one). */
  loopTo?: string;
  /**
   * The optional Next column: where the process goes after this step, when it is not simply the next row. One target
   * (`→ 10`), the end (`end`), or a choice between roads (`works first → 5; looks first → 8`): the first road is the
   * default (what Orbito takes when it runs on its own, and the main row of the drawing); who chooses is the Gate.
   */
  next?: ProcessNext[];
};

/** One road out of a step: a step id, or `end` (the process ends there). `label` names the road of a choice. */
export type ProcessNext = { to: string; label?: string };

export type ProcessNode = { id: string; step: GraphStep; lane: string };
/**
 * `gate` is the gate of the step the edge leaves: the check or approval that stands between the two steps.
 * `kind: 'loop'` marks a back edge (the gate failed, go back); an edge without `kind` goes forward.
 */
export type ProcessEdge = {
  from: string;
  to: string;
  gate?: ProcessGate;
  kind?: 'loop';
  /** The road's name, for an edge of the Next column ("looks first"). */
  label?: string;
  /** The edge is one road of a choice: its step has more than one way on. */
  choice?: true;
};
export type ProcessLane = { id: string; label: string; steps: string[] };
export type ProcessGraph = { nodes: ProcessNode[]; edges: ProcessEdge[]; lanes: ProcessLane[] };

const stripMarkdown = (text: string) =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Cells of a table row; a `|` inside backticks or escaped as `\|` stays in its cell. */
const splitRow = (line: string): string[] => {
  const cells: string[] = [];
  let cell = '';
  let code = false;

  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;

    if (c === '\\' && line[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (c === '`') {
      code = !code;
      cell += c;
    } else if (c === '|' && !code) {
      cells.push(cell);
      cell = '';
    } else cell += c;
  }
  cells.push(cell);
  if (cells[0]?.trim() === '') cells.shift();
  if (cells.length && cells[cells.length - 1]!.trim() === '') cells.pop();

  return cells.map((c) => c.trim());
};

const isDash = (text: string) => /^[—–-]*$/.test(text);

const isSeparator = (cells: string[]) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));

/** The loop marker at the end of a Gate cell: `↺ 5`. */
const LOOP_MARK = '↺';
const LOOP_AT_END = /\s*↺\s*(\d+[a-z]?)\s*$/i;

const PERSON_GATE =
  /\b(person|client|ba|user)\b.*\b(approves?|confirms?|picks?|decides?|says? yes|accepts?|publishes?)\b|\bdecided\b/i;

export const gateOf = (raw: string): ProcessGate | undefined => {
  const text = stripMarkdown(raw);

  if (isDash(text)) return undefined;
  const bold = /\*\*[^*]+\*\*/.test(raw);

  return { text, kind: bold || PERSON_GATE.test(text) ? 'person' : 'check' };
};

const normaliseRole = (text: string) =>
  stripMarkdown(text)
    .toLowerCase()
    .replace(/[\s_]+/g, '-');

/**
 * The Next cell: empty or a dash = the next row; `end`; one target (`→ 10`, `10`); or roads separated by `;` or a
 * line break, each `<name> → <step>` (`→` or `->`), the name optional when there is one road.
 */
export const nextOf = (raw: string): { next?: ProcessNext[]; error?: string } => {
  const text = stripMarkdown(raw.replace(/<br\s*\/?>/gi, ';'));

  if (isDash(text)) return {};
  const next: ProcessNext[] = [];

  for (const part of text
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)) {
    const m = /^(?:(.*?)\s*(?:→|->)\s*)?(end|\d+[a-z]?)$/i.exec(part);

    if (!m) return { error: `"${part}" is not a road: write "<name> → <step>" or "end".` };
    const label = m[1]?.trim();

    next.push({ to: m[2]!.toLowerCase(), ...(label ? { label } : {}) });
  }
  if (next.length > 1 && next.some((n) => !n.label)) return { error: 'every road of a choice needs a name.' };
  if (new Set(next.map((n) => n.to)).size < next.length) return { error: 'two roads lead to the same place.' };

  return next.length ? { next } : {};
};

const skillsOf = (text: string) =>
  stripMarkdown(text)
    .split(/\s*,\s*|\s+and\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !isDash(s));

/**
 * The process table of a skill: the one whose header starts with `# | Step`. Any other table (the landing page's
 * `| # | Section (id) | …` funnel template) is ignored. The number is `3` or, for steps that run side by side,
 * `3a`, `3b`. Problems are reported in `errors`; a bad row is left out, the rest is still returned.
 */
export const parseProcessSteps = (markdown: string): { steps: GraphStep[]; errors: string[] } => {
  const lines = markdown.split(/\r?\n/);
  const steps: GraphStep[] = [];
  const errors: string[] = [];
  const header = lines.findIndex((l) => {
    const cells = splitRow(l.trim());

    return l.trim().startsWith('|') && cells[0]?.toLowerCase() === '#' && cells[1]?.toLowerCase() === 'step';
  });

  if (header < 0) return { steps, errors: ['No process table: no table whose header starts with "# | Step".'] };

  const columns = splitRow(lines[header]!.trim()).map((c) => stripMarkdown(c).toLowerCase());
  const at = (name: string) => columns.indexOf(name);
  const names = ['#', 'step', 'role', 'skill', 'output', 'gate', 'next'];
  const [iN, iStep, iRole, iSkill, iOutput, iGate, iNext] = names.map(at) as number[];

  for (const [name, i] of [
    ['Role', iRole],
    ['Skill', iSkill],
    ['Output', iOutput],
    ['Gate', iGate],
  ] as const) {
    if (i! < 0) errors.push(`The process table has no "${name}" column.`);
  }

  const seen = new Set<string>();

  for (let i = header + 1; i < lines.length; i++) {
    const line = lines[i]!.trim();

    if (!line.startsWith('|')) break;
    const cells = splitRow(line);

    if (isSeparator(cells)) continue;
    const cell = (k: number) => (k >= 0 ? (cells[k] ?? '') : '');
    const n = stripMarkdown(cell(iN!));
    const m = /^(\d+)([a-z]?)$/i.exec(n);

    if (!m) {
      errors.push(`Row "${n || line.slice(0, 30)}": the number must be like 3 or 3a.`);
      continue;
    }
    const id = n.toLowerCase();

    if (seen.has(id)) {
      errors.push(`Step ${n} appears twice.`);
      continue;
    }
    seen.add(id);
    const title = stripMarkdown(cell(iStep!));
    let gateCell = cell(iGate!);
    let loopTo: string | undefined;
    const marks = gateCell.split(LOOP_MARK).length - 1;
    const loop = LOOP_AT_END.exec(gateCell);

    if (marks > 1) errors.push(`Step ${n}: more than one ${LOOP_MARK} marker in the gate.`);
    else if (marks === 1 && !loop) {
      errors.push(`Step ${n}: the ${LOOP_MARK} marker must end the gate, like "${LOOP_MARK} 5".`);
    } else if (loop) {
      loopTo = loop[1]!.toLowerCase();
      gateCell = gateCell.slice(0, loop.index);
    }
    const gate = gateOf(gateCell);
    const road = nextOf(cell(iNext!));

    if (road.error) errors.push(`Step ${n}, Next: ${road.error}`);
    if (road.next && m[2]) errors.push(`Step ${n} runs side by side with others: it cannot choose where to go.`);

    steps.push({
      id,
      n,
      title,
      role: normaliseRole(cell(iRole!)).replace(/^-+$/, ''),
      skills: skillsOf(cell(iSkill!)),
      output: isDash(stripMarkdown(cell(iOutput!))) ? '' : stripMarkdown(cell(iOutput!)),
      ...(gate ? { gate } : {}),
      ...(/\((?:only if|if|optional)\b|\boptional\b/i.test(title) ? { optional: true as const } : {}),
      ...(m[2] ? { parallelGroup: m[1]! } : {}),
      ...(loopTo ? { loopTo } : {}),
      ...(road.next && !m[2] ? { next: road.next } : {}),
    });
  }

  // every road leads to a step of this process (or to its end), and every step can be reached from the first
  const ids = new Set(steps.map((s) => s.id));

  for (const s of steps) {
    const bad = (s.next ?? []).filter((r) => r.to !== 'end' && !ids.has(r.to));

    if (bad.length) {
      errors.push(`Step ${s.n}, Next: ${bad.map((r) => r.to).join(', ')} is not a step of this process.`);
      s.next = (s.next ?? []).filter((r) => !bad.includes(r));
      if (!s.next.length) delete s.next;
    }
  }
  if (steps.some((s) => s.next)) {
    const graph = processGraph(steps);
    const seen = new Set<string>();
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const e of graph.edges) if (e.from === id) walk(e.to);
    };

    if (steps[0]) walk(steps[0].id);
    for (const s of steps) if (!seen.has(s.id)) errors.push(`Step ${s.n} cannot be reached: no road leads to it.`);
  }

  // a loop goes back: its target is a step that comes earlier in the table, or the step itself
  const order = steps.map((s) => s.id);

  for (const s of steps) {
    if (!s.loopTo) continue;
    const target = order.indexOf(s.loopTo);

    if (target < 0) errors.push(`Step ${s.n}: ${LOOP_MARK} ${s.loopTo} is not a step of this process.`);
    else if (target > order.indexOf(s.id)) {
      errors.push(`Step ${s.n}: ${LOOP_MARK} ${s.loopTo} must go back to an earlier step (or this one), not forward.`);
    } else continue;
    delete s.loopTo;
  }

  const runs = new Map<string, number>();
  let last: string | undefined;

  for (const s of steps) {
    if (s.parallelGroup !== last && s.parallelGroup) runs.set(s.parallelGroup, (runs.get(s.parallelGroup) ?? 0) + 1);
    last = s.parallelGroup;
  }
  for (const [group, count] of runs) {
    if (count > 1) errors.push(`The steps ${group}a, ${group}b… are not next to each other.`);
  }
  if (!steps.length && !errors.length) errors.push('The process table has no steps.');

  return { steps, errors };
};

const label = (role: string) => (role ? role.charAt(0).toUpperCase() + role.slice(1).replace(/-/g, ' ') : 'Unassigned');

/**
 * Nodes, edges and swimlanes of a process.
 * - Edges follow the table order. Steps of one parallel group (3a, 3b) all start from the step before the group and
 *   all lead to the step after it: a fan-out and a join. A step with a Next cell leads where it says instead: one road,
 *   or a choice (each road an edge with its `label`, marked `choice`); a road back to an earlier step is a loop; `end`
 *   adds no edge.
 * - A gate is a property of the edge that leaves its step, not a node: in a lane diagram the line between two steps
 *   gets a marker (a person's approval, a check), and a gate adds no box that would break the lanes. A step with a gate
 *   and no next step (the last one) keeps the gate on its node (`step.gate`) only.
 * - A step whose Gate cell ends with `↺ <n>` gets a back edge (`kind: 'loop'`) to step n.
 * - Lanes are the roles, in order of first appearance; a step with no role goes to the lane "unassigned".
 */
export const processGraph = (steps: GraphStep[]): ProcessGraph => {
  const nodes: ProcessNode[] = steps.map((step) => ({ id: step.id, step, lane: step.role || 'unassigned' }));
  const edges: ProcessEdge[] = [];
  // consecutive steps with the same group form one column; every other step is a column of its own
  const columns: GraphStep[][] = [];

  for (const step of steps) {
    const prev = columns[columns.length - 1];

    if (step.parallelGroup && prev?.[0]?.parallelGroup === step.parallelGroup) prev.push(step);
    else columns.push([step]);
  }
  const order = steps.map((s) => s.id);

  for (let c = 0; c < columns.length; c++) {
    for (const from of columns[c]!) {
      const gate = from.gate ? { gate: from.gate } : {};

      // the Next column decides; without it the step leads to the next column of the table
      if (from.next) {
        const choice = from.next.length > 1;

        for (const road of from.next) {
          if (road.to === 'end' || !order.includes(road.to)) continue;
          const back = order.indexOf(road.to) <= order.indexOf(from.id);

          edges.push({
            from: from.id,
            to: road.to,
            ...gate,
            ...(back ? { kind: 'loop' as const } : {}),
            ...(road.label ? { label: road.label } : {}),
            ...(choice ? { choice: true as const } : {}),
          });
        }
        continue;
      }
      for (const to of columns[c + 1] ?? []) edges.push({ from: from.id, to: to.id, ...gate });
    }
  }

  // a loop adds a back edge from the step whose gate can fail to the step work returns to
  for (const step of steps) {
    if (step.loopTo && steps.some((s) => s.id === step.loopTo)) {
      edges.push({ from: step.id, to: step.loopTo, ...(step.gate ? { gate: step.gate } : {}), kind: 'loop' });
    }
  }

  const lanes: ProcessLane[] = [];

  for (const node of nodes) {
    let lane = lanes.find((l) => l.id === node.lane);

    if (!lane) {
      lane = { id: node.lane, label: label(node.step.role), steps: [] };
      lanes.push(lane);
    }
    lane.steps.push(node.id);
  }

  return { nodes, edges, lanes };
};

export type StepStatus = 'todo' | 'current' | 'done' | 'skipped';
export const STEP_STATUSES: StepStatus[] = ['todo', 'current', 'done', 'skipped'];
/** `took`: the road a choice took (a step id or `end`), from `- 4: done → 8`. */
export type StepProgress = { status: StepStatus; note?: string; took?: string };
export type ProcessProgress = {
  /** False when `.orbito/process.md` has no progress section: nothing is known, every step is `todo`. */
  tracked: boolean;
  /** The process named on the `Process: process-<name>` line; none when the line is missing or not filled in. */
  process?: string;
  steps: Record<string, StepProgress>;
  /** The step marked `current`, if exactly one is. */
  current?: string;
  /** The work left the process on purpose (`Off the process: <why>`): the person took another way. */
  off?: string;
  errors: string[];
};

/**
 * Progress of a project through a process, read from a section of `.orbito/process.md` written for this:
 *
 *     ## Process progress
 *     Process: process-new-product
 *     - 1: done — approved by Anna, 2026-12-01
 *     - 2: done
 *     - 3: current
 *     - 4: done → 8 — the person chose to start from the look
 *     - 5: skipped — no accessibility audit this round
 *     Off the process: the person asked for a pitch deck first
 *
 * The `Process: process-<name>` line says which process the steps belong to (`progressBelongsTo`).
 * One line per step: `- <number as in the table>: <todo|current|done|skipped>`, then an optional note after a dash
 * (`—`, `–`, `-`) or a colon; after a choice, `→ <step>` says which road was taken. `Off the process: <why>` says the work
 * left the process on purpose. Steps not listed are `todo`. The phase table of the template (phases 0–5) is not
 * read: it counts phases, not the steps of a process, so any mapping would be a guess.
 */
export const processProgress = (graph: ProcessGraph, processMd: string): ProcessProgress => {
  const steps: Record<string, StepProgress> = {};
  const errors: string[] = [];

  for (const node of graph.nodes) steps[node.id] = { status: 'todo' };
  let which: string | undefined;
  let off: string | undefined;
  const lines = processMd.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+process progress\s*$/i.test(l.trim()));

  if (start < 0) return { tracked: false, steps, errors };

  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!.trim();

    if (/^#{1,6}\s/.test(line)) break;
    const named = /^process\s*:\s*`?([a-z0-9][a-z0-9-]*)`?\s*$/i.exec(line);

    if (named) {
      const name = named[1]!.toLowerCase();

      if (which && which !== name) errors.push('The progress section names more than one process.');
      else which = name;
      continue;
    }
    const leftOff = /^off(?:\s+the)?\s+process\s*:\s*(.+)$/i.exec(line);

    if (leftOff) {
      off = leftOff[1]!.trim();
      continue;
    }
    const m =
      /^[-*]\s+(?:step\s+)?(\d+[a-z]?)\s*:\s*([a-z]+)\b(?:\s*(?:→|->)\s*(\d+[a-z]?|end)\b)?\s*(?:[—–:-]\s*(.*))?$/i.exec(
        line,
      );

    if (!m) {
      if (/^[-*]\s/.test(line)) errors.push(`Not a progress line: "${line.slice(0, 60)}".`);
      continue;
    }
    const id = m[1]!.toLowerCase();
    const status = m[2]!.toLowerCase() as StepStatus;

    if (!steps[id]) errors.push(`Step ${id} is not in this process.`);
    else if (!STEP_STATUSES.includes(status)) errors.push(`Step ${id}: "${m[2]}" is not a status.`);
    else {
      const took = m[3]?.toLowerCase();

      if (took && took !== 'end' && !steps[took]) errors.push(`Step ${id}: → ${took} is not a step of this process.`);
      steps[id] = {
        status,
        ...(took && (took === 'end' || steps[took]) ? { took } : {}),
        ...(m[4]?.trim() ? { note: m[4].trim() } : {}),
      };
    }
  }

  const current = Object.entries(steps).filter(([, p]) => p.status === 'current');

  if (current.length > 1) errors.push(`More than one step is current: ${current.map(([id]) => id).join(', ')}.`);

  return {
    tracked: true,
    ...(which ? { process: which } : {}),
    steps,
    ...(current.length === 1 ? { current: current[0]![0] } : {}),
    ...(off ? { off } : {}),
    errors,
  };
};

/**
 * Does this progress belong to the process `name`? Only when the section says so on its `Process:` line: progress
 * with no such line, or for another process, is never shown on this one.
 */
export const progressBelongsTo = (progress: ProcessProgress, name: string): boolean =>
  progress.tracked && progress.process === name.toLowerCase();
