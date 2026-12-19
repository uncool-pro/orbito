import { describe, expect, it } from 'vitest';

import { definePage, loadProject } from '@uncool-pro/orbito-core';
import type { ScreenMeta } from '@uncool-pro/orbito-core';

import { planModule, planPrototype } from '../src/prototype.ts';

const screen = (meta: Partial<ScreenMeta> = {}) => ({ default: 'C', meta: { title: 'T', ...meta } });

// a list and a detail, approved; one change replaces the detail and puts a new screen between it and the done screen;
// a second change replaces the detail too (the board shows the first change's version by default)
const { project } = loadProject(
  { title: 'Plan', defaultViewport: 'mobile' },
  {
    '/screens/list.screen.tsx': screen(),
    '/screens/detail.screen.tsx': screen({ back: 'list' }),
    '/screens/detail-v2.screen.tsx': screen({ back: 'list' }),
    '/screens/detail-v3.screen.tsx': screen(),
    '/screens/confirm.screen.tsx': screen(),
    '/screens/done.screen.tsx': screen({ viewport: 'desktop' }),
    '/screens/sandbox.screen.tsx': screen(),
  },
  {
    '/flows/a.flow.ts': {
      default: definePage({
        key: 'a',
        name: 'A',
        flows: [
          {
            key: 'F1',
            name: 'Main',
            screens: ['list', 'detail', 'done'],
            versions: [
              {
                key: 'redo',
                name: 'Redo',
                state: 'open',
                screens: [
                  { id: 'detail-v2', replaces: 'detail' },
                  { id: 'confirm', after: 'detail' },
                ],
              },
              { key: 'other', name: 'Other', state: 'open', screens: [{ id: 'detail-v3', replaces: 'detail' }] },
              { key: 'old', name: 'Old', state: 'merged', screens: [] },
            ],
          },
        ],
      }),
    },
  },
);
const ids = (plan: ReturnType<typeof planPrototype>) => plan.screens.map((s) => s.id);

describe('which screens a prototype shows, and where its links lead', () => {
  it('Approved: the approved screens only, the first screen of the first flow first, links to themselves', () => {
    const plan = planPrototype(project, 'approved');

    expect(ids(plan)).toEqual(['list', 'detail', 'done', 'sandbox']);
    expect(plan.to).toEqual({ list: 0, detail: 1, done: 2, sandbox: 3 });
    // nothing depends on where a link starts
    expect(plan.from).toEqual({});
  });

  it("Latest: a change's screen stands in the place of the one it replaces, and the replaced one is gone", () => {
    const plan = planPrototype(project, 'latest');

    expect(ids(plan)).toEqual(['list', 'confirm', 'detail-v2', 'done', 'sandbox']);
    // a link to the detail leads to the first change's version; the second change's version is not drawn, so not exported
    expect(plan.to.detail).toBe(ids(plan).indexOf('detail-v2'));
    expect(plan.to['detail-v3']).toBeUndefined();
    expect(ids(plan)).not.toContain('detail');
  });

  it('Latest: from the changed detail, a link to the done screen goes through the new screen the change put between them', () => {
    const plan = planPrototype(project, 'latest');
    const from = ids(plan).indexOf('detail-v2');

    expect(plan.to.done).toBe(ids(plan).indexOf('done'));
    expect(plan.from[from]).toEqual({ done: ids(plan).indexOf('confirm') });
  });

  it('frames each screen at its viewport, and keeps the way back only to a screen it shows', () => {
    const plan = planPrototype(project, 'latest');
    const by = (id: string) => plan.screens.find((s) => s.id === id)!;

    expect(by('list').frame).toEqual({ key: 'mobile', width: 390, height: 844, kind: 'device' });
    expect(by('done').frame).toMatchObject({ key: 'desktop', kind: 'page' });
    expect(by('detail-v2').back).toBe('list');
  });

  it('the module the app imports names the planned screens and the tables, nothing about flows, titles or codes', () => {
    const source = planModule(planPrototype(project, 'approved'));

    expect(source).toContain('import S0 from "/screens/list.screen.tsx";');
    expect(source).not.toContain('detail-v2');
    expect(source).not.toMatch(/title|code|F1|Main|redo|versions/);
  });

  it('refuses a project with no screens', () => {
    expect(() => planPrototype({ ...project, screens: [] }, 'latest')).toThrow(/no screen/);
  });
});
