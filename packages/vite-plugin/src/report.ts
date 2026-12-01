import type { DsReport, TokenFile } from '@uncool-pro/orbito-core';

/**
 * The report when the check itself fails: the tokens as they are and one error that says so. Never an empty list of
 * issues, which the catalog would read as "all rules pass".
 */
export const failedReport = (tokens: TokenFile, error: unknown): DsReport => ({
  tokens,
  components: [],
  screens: {},
  issues: [
    {
      rule: 'check-failed',
      severity: 'error',
      message: `the design-system check could not run, so nothing is known about the rules: ${String(error)}`,
      hint: 'Run npm run check:ds in the project to see where it stops.',
    },
  ],
  counts: { error: 1, warning: 0, info: 0 },
});
