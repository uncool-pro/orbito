import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { agentToolIn, choiceIn, modeInUse, modelFor, resolveMode, skillModels } from '../src';
import type { AgentTools, ModelProfiles } from '../src';

const profiles: ModelProfiles = {
  optimal: {
    'ui-designer': { model: 'sonnet', effort: 'medium' },
    'ui-designer/look-and-feel': { model: 'opus', effort: 'medium' },
  },
  high: { 'ui-designer': { model: 'opus', effort: 'medium' } },
};

describe('the mode in use, from what the board holds', () => {
  it('follows the order of resolveMode: the environment, then this person, then the team, then optimal', () => {
    expect(modeInUse({})).toEqual({ mode: 'optimal', source: 'default' });
    expect(modeInUse({}, 'high')).toEqual({ mode: 'high', source: 'team' });
    expect(modeInUse({ personal: 'optimal' }, 'high')).toEqual({ mode: 'optimal', source: 'local' });
    expect(modeInUse({ personal: 'optimal', env: 'high' }, 'optimal')).toEqual({ mode: 'high', source: 'env' });
  });

  it('answers the same as resolveMode for every combination', () => {
    const values = [undefined, 'optimal', 'high'] as const;

    for (const env of values)
      for (const personal of values)
        for (const team of values)
          expect(modeInUse({ env, personal }, team)).toEqual(
            resolveMode({ env, local: { models: personal }, team: { models: team } }),
          );
  });
});

describe('models', () => {
  it('resolves the mode per person: environment, then personal, then team, then optimal', () => {
    expect(resolveMode({ env: 'high', local: { models: 'optimal' }, team: { models: 'optimal' } })).toEqual({
      mode: 'high',
      source: 'env',
    });
    expect(resolveMode({ local: { models: 'high' }, team: { models: 'optimal' } })).toEqual({
      mode: 'high',
      source: 'local',
    });
    expect(resolveMode({ env: 'nonsense', team: { models: 'high' } })).toEqual({ mode: 'high', source: 'team' });
    expect(resolveMode({})).toEqual({ mode: 'optimal', source: 'default' });
  });

  it('reads a role from the profile of a mode; unknown roles have none', () => {
    expect(modelFor(profiles, 'high', 'ui-designer')).toEqual({ model: 'opus', effort: 'medium' });
    expect(modelFor(profiles, 'optimal', 'ui-designer')).toEqual({ model: 'sonnet', effort: 'medium' });
    expect(modelFor(profiles, 'high', 'my-agent')).toBeUndefined();
  });

  it('gives a competence its own model when the profile has one, else the role one', () => {
    expect(modelFor(profiles, 'optimal', 'ui-designer', 'look-and-feel')).toEqual({ model: 'opus', effort: 'medium' });
    expect(modelFor(profiles, 'optimal', 'ui-designer', 'ui-audit')).toEqual({ model: 'sonnet', effort: 'medium' });
    expect(skillModels(profiles, 'optimal', 'ui-designer')).toEqual({
      'look-and-feel': { model: 'opus', effort: 'medium' },
    });
    expect(skillModels(profiles, 'optimal', 'ux-designer')).toEqual({});
  });
});

describe('the profiles Orbito ships (satellites/orbit/models.json)', () => {
  const shipped = JSON.parse(
    readFileSync(new URL('../../../satellites/orbit/models.json', import.meta.url), 'utf8'),
  ) as ModelProfiles;
  const EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'];
  const atLeast = (c: { model: string; effort?: string }, model: string, effort: string) =>
    (c.model === 'opus' || c.model === model) && EFFORT.indexOf(c.effort ?? 'medium') >= EFFORT.indexOf(effort);

  it('never go below Sonnet with high effort, except the project manager, who only keeps the record', () => {
    Object.values(shipped).forEach((profile) =>
      Object.entries(profile)
        .filter(([role]) => role !== 'project-manager')
        .forEach(([, c]) => expect(c.model === 'opus' || atLeast(c, 'sonnet', 'high')).toBe(true)),
    );
    expect(shipped.optimal['project-manager']).toEqual({ model: 'sonnet', effort: 'medium' });
  });

  it('run the strategic work on Opus with high effort, very high in the high mode', () => {
    ['orbito', 'ux-designer', 'ui-designer/look-and-feel', 'ux-designer/value-proposition'].forEach((role) => {
      expect(shipped.optimal[role]).toMatchObject({ model: 'opus', effort: 'high' });
      expect(shipped.high[role]).toMatchObject({ model: 'opus', effort: 'xhigh' });
    });
  });
});

describe('the models in another agent tool', () => {
  const shipped = JSON.parse(
    readFileSync(new URL('../../../satellites/orbit/model-tools.json', import.meta.url), 'utf8'),
  ) as AgentTools;
  const profilesShipped = JSON.parse(
    readFileSync(new URL('../../../satellites/orbit/models.json', import.meta.url), 'utf8'),
  ) as ModelProfiles;

  it('knows the tool it is named, else the one whose variable is set, else none', () => {
    expect(agentToolIn(shipped, {}, 'codex')).toBe('codex');
    expect(agentToolIn(shipped, { ORBITO_AGENT: 'gemini' })).toBe('gemini');
    expect(agentToolIn(shipped, { CLAUDECODE: '1' })).toBe('claude-code');
    expect(agentToolIn(shipped, { CURSOR_AGENT: '1' })).toBe('cursor');
    expect(agentToolIn(shipped, {})).toBeUndefined();
    // a name it does not know is not guessed
    expect(agentToolIn(shipped, {}, 'copilot')).toBeUndefined();
  });

  it('turns a tier into the tool model and keeps the effort only where it can be set', () => {
    const tools = shipped.tools;

    expect(choiceIn({ model: 'opus', effort: 'high' }, tools['claude-code'])).toEqual({
      model: 'opus',
      effort: 'high',
    });
    expect(choiceIn({ model: 'opus', effort: 'high' }, tools.codex)).toEqual({
      model: tools.codex!.models.opus,
      effort: 'high',
    });
    expect(choiceIn({ model: 'sonnet', effort: 'high' }, tools.gemini)).toEqual({ model: tools.gemini!.models.sonnet });
    expect(choiceIn({ model: 'opus', effort: 'high' }, undefined)).toEqual({ model: 'opus', effort: 'high' });
  });

  it('has a model for every tier the shipped profiles use, in every tool', () => {
    const tiers = new Set(Object.values(profilesShipped).flatMap((p) => Object.values(p).map((c) => c.model)));

    for (const [id, tool] of Object.entries(shipped.tools))
      for (const tier of tiers) expect(tool.models[tier], `${id}: ${tier}`).toBeTruthy();
  });
});
