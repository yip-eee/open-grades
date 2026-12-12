// Groups assignments by school week for the class screen's Date view ("Week 18 of 19: 12/7 - 12/13").
import type { Assignment } from '@/core/types';

/** Weeks in a semester. TODO: read real term dates from the portal. */
export const SEMESTER_WEEKS = 19;

function startOfWeek(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - x.getDay()); // Sunday
  return x;
}

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const shortDate = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
export const shortDateYear = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`;

export interface WeekGroup {
  key: string;
  title: string;
  items: Assignment[];
}

export function groupByWeek(assignments: Assignment[], termStart: string): WeekGroup[] {
  const start = startOfWeek(parseDay(termStart)).getTime();
  const groups = new Map<number, Assignment[]>();
  const undated: Assignment[] = [];
  for (const a of assignments) {
    const iso = a.dueDate ?? a.gradedDate;
    if (!iso) {
      undated.push(a);
      continue;
    }
    const wk = startOfWeek(parseDay(iso)).getTime();
    groups.set(wk, [...(groups.get(wk) ?? []), a]);
  }
  const out: WeekGroup[] = [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([wk, items]) => {
      const n = Math.round((wk - start) / (7 * 86400000)) + 1;
      const from = new Date(wk);
      const to = new Date(wk);
      to.setDate(to.getDate() + 6);
      const label = n >= 1 && n <= SEMESTER_WEEKS ? `Week ${n} of ${SEMESTER_WEEKS}: ` : '';
      return {
        key: String(wk),
        title: `${label}${shortDate(from)} - ${shortDate(to)}`,
        items: items.sort((a, b) => (b.dueDate ?? '').localeCompare(a.dueDate ?? '')),
      };
    });
  if (undated.length) out.push({ key: 'none', title: 'No date', items: undated });
  return out;
}
