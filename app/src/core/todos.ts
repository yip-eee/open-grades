// To-do list model: plain data and pure functions, no React or storage.
// Items are typed in by the student today. `source` and `externalId` are there so a later import
// (Google Classroom coursework, Aeries assignments) can add and update its own items without
// duplicating them or undoing what the student checked off.

export type TodoSource = 'local' | 'classroom';

export interface Todo {
  id: string;
  title: string;
  done: boolean;
  createdAt: string; // ISO date-time
  completedAt?: string; // ISO date-time, set while done
  /** ISO date-time of the last edit; sync uses it to pick the later edit. Unset on items never edited. */
  updatedAt?: string;
  due?: string; // YYYY-MM-DD, local day
  classId?: string; // a class from the grades snapshot
  notes?: string;
  source: TodoSource;
  /** The item's id in its source (e.g. a Classroom courseWork id). Unset for local items. */
  externalId?: string;
  /** Link back to the item in its source, if it has one. */
  externalUrl?: string;
}

export type TodoInput = Pick<Todo, 'title'> & Partial<Pick<Todo, 'due' | 'classId' | 'notes'>>;

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Whole days from `today` to `due` (negative when overdue). */
export function daysUntil(due: string, today: Date): number {
  const a = parseDayKey(dayKey(today)).getTime();
  return Math.round((parseDayKey(due).getTime() - a) / 86400000);
}

let seq = 0;
export function newTodoId(now = Date.now()): string {
  seq = (seq + 1) % 1000;
  return `todo-${now.toString(36)}-${seq}-${Math.random().toString(36).slice(2, 6)}`;
}

/** A new local item, or null when the title is blank. */
export function makeTodo(input: TodoInput, now = new Date()): Todo | null {
  const title = input.title.trim();
  if (!title) return null;
  const notes = input.notes?.trim();
  return {
    id: newTodoId(now.getTime()),
    title,
    done: false,
    createdAt: now.toISOString(),
    source: 'local',
    ...(input.due ? { due: input.due } : {}),
    ...(input.classId ? { classId: input.classId } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function setDone(todo: Todo, done: boolean, now = new Date()): Todo {
  if (todo.done === done) return todo;
  const { completedAt: _, ...rest } = todo;
  const updatedAt = now.toISOString();
  return done ? { ...rest, done, completedAt: updatedAt, updatedAt } : { ...rest, done, updatedAt };
}

/** Open items first, soonest due first (undated after dated, oldest first); then done items, latest first. */
export function compareTodos(a: Todo, b: Todo): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.done) return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
  if (a.due && b.due && a.due !== b.due) return a.due.localeCompare(b.due);
  if (!!a.due !== !!b.due) return a.due ? -1 : 1;
  return a.createdAt.localeCompare(b.createdAt);
}

export type TodoGroupId = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'undated' | 'done';

export const GROUP_TITLES: Record<TodoGroupId, string> = {
  overdue: 'Overdue',
  today: 'Today',
  tomorrow: 'Tomorrow',
  week: 'Next 7 days',
  later: 'Later',
  undated: 'No date',
  done: 'Done',
};

function groupOf(t: Todo, today: Date): TodoGroupId {
  if (t.done) return 'done';
  if (!t.due) return 'undated';
  const n = daysUntil(t.due, today);
  if (n < 0) return 'overdue';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n <= 7) return 'week';
  return 'later';
}

/** Sorted items in their sections, empty sections left out. */
export function groupTodos(todos: Todo[], today: Date): { id: TodoGroupId; title: string; items: Todo[] }[] {
  const order: TodoGroupId[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'undated', 'done'];
  const by = new Map<TodoGroupId, Todo[]>(order.map((g) => [g, []]));
  for (const t of [...todos].sort(compareTodos)) by.get(groupOf(t, today))!.push(t);
  return order.filter((g) => by.get(g)!.length).map((g) => ({ id: g, title: GROUP_TITLES[g], items: by.get(g)! }));
}

/** "Today", "Tomorrow", "Yesterday", "Fri", "Dec 20", "3 days late". */
export function dueLabel(due: string, today: Date): string {
  const n = daysUntil(due, today);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n < 0) return `${-n} days late`;
  const d = parseDayKey(due);
  if (n < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}

export const openCount = (todos: Todo[]) => todos.reduce((n, t) => n + (t.done ? 0 : 1), 0);

/**
 * Merges items from an outside source (e.g. Google Classroom) into the list. Matches on source + externalId:
 * a known item gets the source's title, due date, class and link, but keeps the student's done state and notes;
 * a new one is added. Items the source no longer lists are left alone (the student may still want them).
 */
export function mergeImported(existing: Todo[], source: Exclude<TodoSource, 'local'>, incoming: (TodoInput & { externalId: string; externalUrl?: string; done?: boolean })[], now = new Date()): Todo[] {
  const out = [...existing];
  const index = new Map(out.map((t, i) => [`${t.source}:${t.externalId ?? ''}`, i] as const));
  for (const item of incoming) {
    const title = item.title.trim();
    if (!title || !item.externalId) continue;
    const at = index.get(`${source}:${item.externalId}`);
    if (at != null) {
      const prev = out[at];
      const next: Todo = { ...prev, title, due: item.due, classId: item.classId ?? prev.classId, externalUrl: item.externalUrl ?? prev.externalUrl };
      if (!next.due) delete next.due;
      const changed = next.title !== prev.title || next.due !== prev.due || next.classId !== prev.classId || next.externalUrl !== prev.externalUrl;
      if (changed) next.updatedAt = now.toISOString();
      // The source saying it's turned in checks it off; it never un-checks what the student checked.
      out[at] = item.done && !prev.done ? setDone(next, true, now) : changed ? next : prev;
    } else {
      const t: Todo = {
        ...makeTodo({ title, due: item.due, classId: item.classId, notes: item.notes }, now)!,
        source,
        externalId: item.externalId,
        ...(item.externalUrl ? { externalUrl: item.externalUrl } : {}),
      };
      index.set(`${source}:${item.externalId}`, out.length);
      out.push(item.done ? setDone(t, true, now) : t);
    }
  }
  return out;
}
