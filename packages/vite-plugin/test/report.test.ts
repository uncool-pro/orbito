import { describe, expect, it } from 'vitest';

import { failedReport } from '../src/report.ts';

describe('failedReport', () => {
  it('says the check failed, so it never reads as "all rules pass"', () => {
    const r = failedReport({ color: [] }, new TypeError('boom'));

    expect(r.counts.error).toBe(1);
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]?.rule).toBe('check-failed');
    expect(r.issues[0]?.message).toContain('boom');
    expect(r.tokens).toEqual({ color: [] });
  });
});
