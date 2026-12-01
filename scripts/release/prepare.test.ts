import { describe, expect, it } from 'vitest';

import { nextVersion, pinClone } from './prepare.ts';

describe('pinClone', () => {
  const readme =
    '1. Clone Orbito:\n   ```sh\n   git clone https://github.com/uncool-pro/orbito\n   cd orbito\n   ```\n';

  it('points a plain clone at the stable tag', () => {
    expect(pinClone(readme, '0.9.70')).toContain('git clone --branch v0.9.70 https://github.com/uncool-pro/orbito\n');
  });

  it('moves an earlier pin to the new version, and only the clone line changes', () => {
    const once = pinClone(readme, '0.9.70');
    const twice = pinClone(once, '0.9.71');

    expect(twice).toContain('git clone --branch v0.9.71 https://github.com/uncool-pro/orbito\n');
    expect(twice).not.toContain('v0.9.70');
    expect(twice.replace('--branch v0.9.71 ', '')).toBe(readme);
  });

  it('leaves other links to the repository alone', () => {
    const text = `${readme}See https://github.com/uncool-pro/orbito/releases/latest\n`;

    expect(pinClone(text, '0.9.70')).toContain('See https://github.com/uncool-pro/orbito/releases/latest\n');
  });

  it('refuses a README without the clone line, so a release never goes out with it unpinned', () => {
    expect(() => pinClone('# Orbito\n', '0.9.70')).toThrow(/git clone/);
  });
});

describe('nextVersion', () => {
  it('finishes a beta as its stable version', () => {
    expect(nextVersion('0.9.70-beta.3', 'stable')).toBe('0.9.70');
  });
});
