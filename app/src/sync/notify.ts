import type { GradeChange } from '@/core/types';

/** Shows one local notification per changed class, respecting the user's alert rules. */
export async function notifyChanges(_changes: GradeChange[]): Promise<void> {
  throw new Error('TODO: notifyChanges');
}
