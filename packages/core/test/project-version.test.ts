import { describe, expect, it } from 'vitest';

import { checkProjectVersion, PROJECT_FORMAT, projectVersionOf, readProjectVersion } from '../src';

const file = (orbito: string, format = PROJECT_FORMAT) => JSON.stringify({ schema: 1, orbito, format });

describe('the version a project was last updated with', () => {
  it('says nothing about a project without the file (made before it existed)', () => {
    expect(checkProjectVersion(null, '0.10.0')).toEqual([]);
  });

  it('says nothing when the project and the engine are the same version', () => {
    expect(checkProjectVersion(file('0.10.0'), '0.10.0')).toEqual([]);
  });

  it('warns when the project was last updated with another version, and says what to run', () => {
    const [problem, ...rest] = checkProjectVersion(file('0.9.69'), '0.10.0');

    expect(rest).toEqual([]);
    expect(problem).toMatchObject({ level: 'warning', file: '.orbito/project.json' });
    expect(problem?.message).toContain('0.9.69');
    expect(problem?.message).toContain('0.10.0');
    expect(problem?.message).toContain('npm run update');
  });

  it('fails with an error when the format is newer than this Orbito reads, and asks for an Orbito update', () => {
    const [problem, ...rest] = checkProjectVersion(file('0.11.0', PROJECT_FORMAT + 1), '0.10.0');

    expect(rest).toEqual([]);
    expect(problem).toMatchObject({ level: 'error', file: '.orbito/project.json' });
    expect(problem?.message).toContain('newer Orbito');
    expect(problem?.message).toContain('npm run update');
  });

  it('warns, never throws, when the file cannot be read', () => {
    for (const text of [
      '<<<<<<< HEAD',
      '[]',
      '{"orbito": 1, "format": 1}',
      '{"orbito": "0.10.0", "format": "1"}',
      '{"orbito":"0.10.0","format":0}',
    ])
      expect(checkProjectVersion(text, '0.10.0')).toMatchObject([{ level: 'warning' }]);
  });

  it('does not compare versions when the engine does not know its own', () => {
    expect(checkProjectVersion(file('0.9.69'), '?')).toEqual([]);
  });

  it('writes the file this Orbito reads, and never lowers a newer format', () => {
    expect(projectVersionOf('0.10.0')).toEqual({ schema: 1, orbito: '0.10.0', format: PROJECT_FORMAT });
    expect(projectVersionOf('0.10.0', PROJECT_FORMAT + 1).format).toBe(PROJECT_FORMAT + 1);
    expect(readProjectVersion(JSON.stringify(projectVersionOf('0.10.0')))).toEqual(projectVersionOf('0.10.0'));
  });
});
