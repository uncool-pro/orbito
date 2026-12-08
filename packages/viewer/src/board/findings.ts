import { useEffect, useState } from 'react';

/**
 * Finding titles of a version's report: the first table whose first column is a number is read as
 * `| # | ... | title | ...` (the column named "finding", "problem" or "title", else the last one).
 */
export const parseFindings = (md: string): Record<number, string> => {
  const out: Record<number, string> = {};
  let titleCol = -1;

  md.split(/\r?\n/).forEach((line) => {
    if (!line.trim().startsWith('|')) return;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim().replace(/\*\*|`/g, ''));

    if (titleCol < 0 && !/^\d+$/.test(cells[0] ?? '')) {
      const i = cells.findIndex((c) => /^(finding|problem|title|uwaga|problem)$/i.test(c));

      if (i > 0) titleCol = i;

      return;
    }
    const n = Number(cells[0]);

    if (!Number.isInteger(n)) return;
    const text = cells[titleCol > 0 ? titleCol : cells.length - 1] ?? '';

    out[n] = text.length > 140 ? `${text.slice(0, 139)}…` : text;
  });

  return out;
};

/** The finding titles of a change's report, read in dev (a build has no report to read); empty without one. */
export const useFindingTitles = (report?: string) => {
  const [titles, setTitles] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!report || !import.meta.env.DEV) return;
    let live = true;

    fetch(`/__orbito/file?path=${encodeURIComponent(report)}`)
      .then((r) => (r.ok ? r.text() : ''))
      .then((md) => live && setTitles(parseFindings(md)))
      .catch(() => undefined);

    return () => {
      live = false;
    };
  }, [report]);

  return titles;
};
