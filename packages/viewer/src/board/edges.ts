import type { Edge } from '@uncool-pro/orbito-core';

/** The arrows the board draws: those inside a feature. The layout also computes `outer` ones (a version pointing up at its
 * original); they stay in the data but are not drawn, so a screen is never joined to another feature by a line. */
export const drawnEdges = (edges: Edge[]): Edge[] => edges.filter((e) => e.kind !== 'outer');
