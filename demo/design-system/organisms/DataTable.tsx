import type { ReactNode } from 'react';

import { Text } from '../atoms/Text';

export type Column = {
  key: string;
  label: string;
  /** A CSS grid track: `2fr`, `120px`, `minmax(0, 1fr)`. */
  width?: string;
  align?: 'start' | 'end';
};

export type Row = { id: string; cells: Record<string, ReactNode> };

/**
 * A table of records on a web page: column names on a quiet band, rows of at least 64px with hairlines between them.
 * Cells hold design-system pieces (a plant thumb with its name, a badge, text).
 */
export const DataTable = ({ columns, rows }: { columns: Column[]; rows: Row[] }) => {
  const template = columns.map((c) => c.width ?? 'minmax(0, 1fr)').join(' ');
  const cell = (c: Column) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: c.align === 'end' ? 'flex-end' : 'flex-start',
    gap: 'var(--space-3)',
    minWidth: 0,
  });

  return (
    <div role="table" style={{ display: 'flex', flexDirection: 'column' }}>
      <div
        role="row"
        style={{
          display: 'grid',
          gridTemplateColumns: template,
          gap: 'var(--space-4)',
          padding: 'var(--space-3) var(--space-6)',
          background: 'var(--color-surface-sunken)',
        }}
      >
        {columns.map((c) => (
          <div key={c.key} role="columnheader" style={cell(c)}>
            <Text variant="label" tone="muted">
              {c.label}
            </Text>
          </div>
        ))}
      </div>
      {rows.map((r) => (
        <div
          key={r.id}
          role="row"
          style={{
            display: 'grid',
            gridTemplateColumns: template,
            gap: 'var(--space-4)',
            minHeight: 'var(--size-row)',
            padding: 'var(--space-2) var(--space-6)',
            boxShadow: 'inset 0 -1px 0 var(--color-line)',
          }}
        >
          {columns.map((c) => (
            <div key={c.key} role="cell" style={cell(c)}>
              {r.cells[c.key]}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
