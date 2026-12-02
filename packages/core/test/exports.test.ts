import { describe, expect, it } from 'vitest';

import * as core from '../src';

// The names `@uncool-pro/orbito-core` exports. A change to this list is a change to a surface people's projects and
// satellites may use: it needs a line in COMPATIBILITY.md (or the reason the name is internal) in the same pull request.
const EXPORTS = [
  'BUILT_IN_VIEWPORTS',
  'COMMENT_STATUSES',
  'DEFAULT_STATUS',
  'DS_LEVELS',
  'FG',
  'G',
  'LEAD_SKILLS',
  'MODEL_MODES',
  'PROJECT_FILE',
  'PROJECT_FORMAT',
  'PROJECT_SATELLITES',
  'SATELLITE_FILE',
  'SKILL_KINDS',
  'STATUSES',
  'TOKEN_GROUPS',
  'buildTeam',
  'byCreated',
  'cardSize',
  'checkProjectVersion',
  'computeFlowGraph',
  'computeLayout',
  'contrastRatio',
  'defineConfig',
  'defineDocs',
  'definePage',
  'defineScreen',
  'featureLinks',
  'featureOf',
  'findScreen',
  'flowStatusId',
  'formatComment',
  'groupTargets',
  'isCommentStatus',
  'isModelMode',
  'isProcess',
  'isStatus',
  'kindOf',
  'linkSources',
  'listOf',
  'loadProject',
  'modelFor',
  'orthoPath',
  'parseComment',
  'parseFrontmatter',
  'parseRequirements',
  'parseSteps',
  'projectVersionOf',
  'purposeOf',
  'readProjectVersion',
  'readSatellite',
  'resolveMode',
  'resolveSatellites',
  'screenIdOf',
  'screenName',
  'sharedTargets',
  'skillModels',
  'statusOf',
  'targetsOf',
  'tokensToCss',
];

describe('what @uncool-pro/orbito-core exports', () => {
  it('is the list in this file', () => {
    expect(Object.keys(core).sort()).toEqual(EXPORTS);
  });
});
