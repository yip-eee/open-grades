// Pure parsing helpers for Aeries pages. Use htmlparser2 + css-select + domutils
// (they run in React Native; cheerio does not without polyfills).
import type { Assignment, Category, SchoolClass } from '../../types';

/** Parses "A- (91.40%)" into { letter, percent }. */
export function parseMarkAndScore(_text: string): { letter?: string; percent?: number } {
  throw new Error('TODO: parseMarkAndScore');
}

/** Parses the JSON from Widgets/ClassSummary/GetClassSummary. */
export function parseClassSummary(_json: unknown, _termId: string): SchoolClass[] {
  throw new Error('TODO: parseClassSummary');
}

/** Parses the GradebookDetails page HTML. */
export function parseGradebookDetails(_html: string, _classId: string): { assignments: Assignment[]; categories: Category[] } {
  throw new Error('TODO: parseGradebookDetails');
}
