/**
 * The bookkeeping behind an optimistic save: the board shows the new value at once, and the answer comes later. Two
 * rules keep slow or failing answers from undoing newer work:
 *   - a failed save puts back only the fields it changed, and only those no later save has touched since;
 *   - an answer older than the latest request is ignored (the latest one carries the file as it is after everything).
 */
export const createLedger = () => {
  let counter = 0;
  const latest = new Map<string, number>();

  return {
    /** A new request that changes these fields: its number. */
    begin(fields: string[]): number {
      counter += 1;
      for (const field of fields) latest.set(field, counter);

      return counter;
    },
    /** Does request `n` still own `field` (no later request changed it)? A failed save rolls back only such fields. */
    owns: (n: number, field: string): boolean => latest.get(field) === n,
    /** Is request `n` the newest one? Only its answer is applied. */
    isLatest: (n: number): boolean => n === counter,
  };
};
