import type { GradeChange, Snapshot } from './types';

/** Compares two snapshots and lists what changed, for notifications and change markers. */
export function diffSnapshots(_before: Snapshot | null, _after: Snapshot): GradeChange[] {
  throw new Error('TODO: diffSnapshots');
}
