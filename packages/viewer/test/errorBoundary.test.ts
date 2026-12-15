import { describe, expect, it } from 'vitest';

import { ErrorBoundary } from '../src/app/ErrorBoundary';

// The app-level boundary used to keep its crash box until a reload, even after the person went elsewhere. It now takes
// the address as its reset key: another address clears the crash, the same one keeps it (so a crash does not loop).
describe('the error boundary', () => {
  const crash = new Error('boom');
  const props = (resetKey?: string) => ({ name: 'Orbito', children: null, resetKey });

  it('clears a crash when the address changes', () => {
    expect(ErrorBoundary.getDerivedStateFromProps(props('#/board'), { error: crash, resetKey: '#/review/x' })).toEqual({
      error: null,
      resetKey: '#/board',
    });
  });

  it('keeps the crash while the address stays the same, and a boundary with no key keeps it as before', () => {
    expect(
      ErrorBoundary.getDerivedStateFromProps(props('#/review/x'), { error: crash, resetKey: '#/review/x' }),
    ).toBeNull();
    expect(ErrorBoundary.getDerivedStateFromProps(props(), { error: crash })).toBeNull();
  });
});
