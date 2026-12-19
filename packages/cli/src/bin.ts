#!/usr/bin/env node
/**
 * orbito — command line of Orbito.
 *
 *   orbito check ds [--json] [--root <dir>] [--strict] [--verbose]   design-system rules; exit 1 on errors (--strict: also on warnings); --verbose also lists info
 *   orbito check flows [--json] [--root <dir>]                         flows against the project: screens that are gone, states and hints that point nowhere, and whether the diagram can be read; exit 1 on a warning or a readability issue
 *   orbito export [<screen-id>] [--out <dir>] [--root <dir>]          one screen as a static site (default: site.screen from orbito.config.ts)
 *   orbito export --prototype [--version approved|latest] [--out <file.zip>] [--root <dir>]   the clickable prototype as a zip of static files (default: latest, into the current folder)
 *   orbito models [optimal|high] [--team] [--agent <tool>] [--root <dir>]  show or switch how the agents use models, for you (or --team: the team's default), named as the agent tool names them
 *   orbito update [--pull [--beta | --version <x>]] [--no-install] [--json] [--root <dir>]   refresh the project's Orbito skills, agents and commands (--pull: move Orbito to the newest stable release first; --beta: the newest beta; --version: that release)
 *   orbito use [--beta | --version <x>]                              move this Orbito folder to a released version (after cloning it), then run npm ci there
 */
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

import { analyzeProject } from './analyze.ts';
import { moveToRelease } from './releases.ts';
import { exportSite } from './export.ts';
import { buildPrototype } from './prototype.ts';
import { checkProjectFlows, LINKS_ON_THE_BOARD } from './flows-check.ts';
import { agentToolIn, choiceIn, isChangeView, MODEL_SETTINGS_PATH, PERSONAL_SATELLITES } from '@uncool-pro/orbito-core';
import type { ModelMode } from '@uncool-pro/orbito-core';

import { currentMode, readAgentTools, readProfiles, saveMode, TEAM_SETTINGS } from './models.ts';
import { toolRoot, updateProject } from './update.ts';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);

  return i >= 0 ? args[i + 1] : undefined;
};

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: number, s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);

const checkDs = () => {
  const root = resolve(opt('root') ?? process.cwd());
  const report = analyzeProject({ root });

  if (flag('json')) {
    process.stdout.write(
      `${JSON.stringify({ counts: report.counts, issues: report.issues, components: report.components }, null, 2)}\n`,
    );
  } else {
    const mark = { error: paint(31, 'error'), warning: paint(33, 'warn '), info: paint(36, 'info ') };

    report.issues
      .filter((i) => flag('verbose') || i.severity !== 'info')
      .forEach((i) => {
        const where = i.file ? `${i.file}${i.line ? `:${i.line}` : ''}` : '';

        console.log(`${mark[i.severity]}  ${paint(2, i.rule.padEnd(16))} ${where ? `${where}  ` : ''}${i.message}`);
        if (i.hint) console.log(`       ${paint(2, `→ ${i.hint}`)}`);
      });
    const c = report.counts;

    console.log(
      `\n${report.components.length} components, ${Object.keys(report.screens).length} screens · ${paint(31, `${c.error} errors`)}, ${paint(33, `${c.warning} warnings`)}, ${c.info} info${c.info && !flag('verbose') ? ' (--verbose to list)' : ''}`,
    );
  }
  const fail = report.counts.error > 0 || (flag('strict') && report.counts.warning > 0);

  process.exitCode = fail ? 1 : 0;
};

const checkFlowsCmd = async () => {
  try {
    const report = await checkProjectFlows(resolve(opt('root') ?? process.cwd()));

    if (flag('json'))
      process.stdout.write(`${JSON.stringify(report, null, 2)}
`);
    else {
      for (const p of report.pages) {
        for (const w of p.warnings.filter((q) => flag('verbose') || q.severity === 'warning'))
          console.log(`${w.severity === 'warning' ? paint(33, 'warn ') : paint(36, 'info ')}  ${p.key}  ${w.message}`);
        for (const i of p.issues) console.log(`${paint(31, 'hard ')}  ${p.key}  ${i.message}`);
      }
      const c = report.counts;

      console.log(
        `
${report.pages.length} pages · ${paint(33, `${c.warnings} warnings`)}, ${paint(31, `${c.issues} readability issues`)}, ${c.info} info${c.info && !flag('verbose') ? ' (--verbose to list)' : ''}`,
      );
      console.log(LINKS_ON_THE_BOARD);
    }
    process.exitCode = report.counts.warnings > 0 || report.counts.issues > 0 ? 1 : 0;
  } catch (e) {
    console.error(paint(31, 'check flows failed: ') + (e instanceof Error ? e.message : String(e)));
    process.exitCode = 1;
  }
};

const exportCmd = async (screen: string | undefined) => {
  try {
    const r = await exportSite({ root: resolve(opt('root') ?? process.cwd()), screen, out: opt('out') });

    console.log(
      `exported ${r.screen} (${r.file}) → ${r.out}/index.html, ${Math.round(r.bytes / 1024)} kB${r.copied ? `, ${r.copied} files from public/` : ''}`,
    );
  } catch (e) {
    console.error(paint(31, 'export failed: ') + (e instanceof Error ? e.message : String(e)));
    process.exitCode = 1;
  }
};

/** The prototype as a zip, written where the person asks (a .zip file, never over a folder), by default into the current folder. */
const exportPrototypeCmd = async () => {
  const version = opt('version') ?? 'latest';

  try {
    if (!isChangeView(version)) throw new Error('--version is approved or latest');
    const out = opt('out');

    if (out !== undefined && !/\.zip$/i.test(out)) throw new Error('--out names a .zip file');
    if (out !== undefined && existsSync(out) && !statSync(out).isFile()) throw new Error(`${out} is not a file`);
    const r = await buildPrototype({ root: resolve(opt('root') ?? process.cwd()), version });
    const file = resolve(out ?? r.name);

    writeFileSync(file, r.zip);
    console.log(
      `exported the prototype (${version}): ${r.screens} screens, ${r.files.length} files, ${Math.round(r.zip.length / 1024)} kB → ${relative(process.cwd(), file).startsWith(`..`) ? file : relative(process.cwd(), file)}`,
    );
    r.problems.forEach((p) => console.log(paint(33, `! not in the prototype, it does not load: ${p.file}`)));
    console.log(paint(2, 'Static files to host yourself or open in a browser: Orbito does not host or share them.'));
  } catch (e) {
    console.error(paint(31, 'export failed: ') + (e instanceof Error ? e.message : String(e)));
    process.exitCode = 1;
  }
};

const updateCmd = () => {
  try {
    const r = updateProject({
      root: resolve(opt('root') ?? process.cwd()),
      pull: flag('pull'),
      channel: { beta: flag('beta'), version: opt('version') },
      install: !flag('no-install'),
    });

    if (flag('json')) return void process.stdout.write(JSON.stringify(r));

    console.log(r.tool.from === r.tool.to ? `Orbito ${r.tool.to}` : `Orbito ${r.tool.from} → ${r.tool.to}`);
    r.tool.commits?.forEach((c) => console.log(`  · ${c}`));
    const changes = [
      ...r.added.map((x) => `+ ${x}`),
      ...r.updated.map((x) => `~ ${x}`),
      ...r.removed.map((x) => `- ${x}`),
    ];

    console.log(changes.length ? changes.join('\n') : 'skills, agents and commands are up to date');
    r.conflicts.forEach((x) =>
      console.log(
        paint(
          33,
          `! ${x}: one of yours has this name, so Orbito's was not installed — rename yours and run the update again`,
        ),
      ),
    );
    if (r.satellites?.length) console.log(paint(2, `satellites on: ${r.satellites.join(', ')}`));
    if (r.personal?.length) console.log(paint(2, `on only for you (${PERSONAL_SATELLITES}): ${r.personal.join(', ')}`));
    for (const x of r.replaced ?? [])
      console.log(
        x.changed
          ? paint(
              33,
              `! Orbito's ${x.id} has a new version; your team's ${x.by} works in its place. Ask your AI to compare them: ${x.path}`,
            )
          : paint(2, `your team's ${x.by} works in place of Orbito's ${x.id}`),
      );
    r.warnings?.forEach((w) => console.log(paint(33, `! ${w}`)));
    if (r.incoming?.length)
      console.log(
        paint(
          33,
          `! you changed ${r.incoming.join(', ')}: yours stay as they are, and Orbito's new versions wait in .orbito/incoming/ — /orbito-update helps you compare and merge them`,
        ),
      );
    if (r.backedUp.length)
      console.log(paint(33, `! saved before they were replaced or removed: ${r.backedUp.join(', ')}`));
    console.log(
      paint(
        2,
        'Your screens, flows and design system were not changed. New template pieces are listed in CHANGELOG.md of Orbito.',
      ),
    );
  } catch (e) {
    console.error(paint(31, 'update failed: ') + (e instanceof Error ? e.message : String(e)));
    process.exitCode = 1;
  }
};

const modelsCmd = (mode: string | undefined) => {
  if (mode && mode !== 'optimal' && mode !== 'high') {
    console.error(`${paint(31, 'models: ')}use optimal or high`);
    process.exitCode = 1;

    return;
  }
  const root = resolve(opt('root') ?? process.cwd());
  const team = flag('team');

  if (mode) saveMode(root, mode as ModelMode, team);
  const { mode: active, source } = currentMode(root);
  const from = {
    env: 'ORBITO_MODELS environment variable',
    local: `your setting, ${MODEL_SETTINGS_PATH}`,
    team: "the team's default, .orbito/settings.json",
    default: 'default',
  }[source];

  if (mode)
    console.log(
      team
        ? `saved as the team's default (${TEAM_SETTINGS}, commit it to share)`
        : `saved for you only (${MODEL_SETTINGS_PATH}, not shared through git)`,
    );
  const orbit = resolve(toolRoot(), 'satellites/orbit');
  const tools = readAgentTools(root, orbit);
  const named = opt('agent');
  const toolId = agentToolIn(tools, process.env, named);
  const tool = toolId ? tools?.tools[toolId] : undefined;

  if (named && !toolId) {
    console.error(
      `${paint(31, 'models: ')}no agent tool "${named}"; known: ${Object.keys(tools?.tools ?? {}).join(', ')}`,
    );
    process.exitCode = 1;

    return;
  }
  console.log(`models: ${active} — ${from}`);
  console.log(
    tool
      ? `agent tool: ${tool.name}${tools?.checked ? ` (models checked ${tools.checked})` : ''}`
      : `agent tool: not recognised, so the names are Claude's; in another tool run it with --agent ${Object.keys(tools?.tools ?? {}).join('|')}`,
  );
  const profile = readProfiles(root, orbit)?.[active] ?? {};

  Object.entries(profile).forEach(([role, raw]) => {
    const c = choiceIn(raw, tool);

    console.log(`  ${role.padEnd(36)} ${c.model}${c.effort ? ` · ${c.effort}` : ''}`);
  });
  console.log(
    paint(
      2,
      `Orbito passes these to each agent it calls (role/skill: for that competence); agent files are not changed. Orbito itself runs on the model you pick in your agent.${tool ? ` In ${tool.name}: ${tool.how}.` : ''}${tool?.models.opus === 'inherit' ? ' "inherit": the agent runs on the model picked in the tool.' : ''}`,
    ),
  );
};

const useCmd = () => {
  try {
    const { tag } = moveToRelease(toolRoot(), { beta: flag('beta'), version: opt('version') });

    console.log(`Orbito folder on ${tag}. Next: npm ci (in ${toolRoot()})`);
  } catch (e) {
    console.error(paint(31, 'use failed: ') + (e instanceof Error ? e.message : String(e)));
    process.exitCode = 1;
  }
};

const [cmd, sub] = args.filter(
  (a) => !a.startsWith('--') && a !== opt('root') && a !== opt('out') && a !== opt('version') && a !== opt('agent'),
);

if (cmd === 'check' && sub === 'ds') checkDs();
else if (cmd === 'check' && sub === 'flows') await checkFlowsCmd();
else if (cmd === 'export' && flag('prototype')) await exportPrototypeCmd();
else if (cmd === 'export') await exportCmd(sub);
else if (cmd === 'update') updateCmd();
else if (cmd === 'models') modelsCmd(sub);
else if (cmd === 'use') useCmd();
else {
  console.log(
    'Usage: orbito check ds [--json] [--root <dir>] [--strict] [--verbose]\n       orbito export [<screen-id>] [--out <dir>] [--root <dir>]\n       orbito export --prototype [--version approved|latest] [--out <file.zip>] [--root <dir>]\n       orbito models [optimal|high] [--team] [--agent claude-code|codex|gemini|cursor] [--root <dir>]\n       orbito update [--pull [--beta | --version <x>]] [--no-install] [--root <dir>]\n       orbito use [--beta | --version <x>]',
  );
  process.exitCode = cmd ? 1 : 0;
}
