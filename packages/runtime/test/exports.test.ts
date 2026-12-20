import { describe, expect, it } from 'vitest';

import * as runtime from '../src';

// The names `@uncool-pro/orbito-runtime` exports: what mockups import. A change to this list needs a line in
// COMPATIBILITY.md in the same pull request.
const EXPORTS = [
  'DeviceScreen',
  'FrameContext',
  'Link',
  'PageScreen',
  'Transition',
  'currentScreenId',
  'goBack',
  'goTo',
  'registerParents',
  'registerRoutes',
  'screenHash',
  'useFrame',
  'useLinkProps',
];

describe('what @uncool-pro/orbito-runtime exports', () => {
  it('is the list in this file', () => {
    expect(Object.keys(runtime).sort()).toEqual(EXPORTS);
  });
});
