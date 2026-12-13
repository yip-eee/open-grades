import { describe, expect, it } from 'vitest';
import { compareTodos, daysUntil, dueLabel, groupTodos, makeTodo, mergeImported, openCount, setDone, type Todo } from './todos';

const today = new Date(2026, 11, 13, 15, 30); // Sun Dec 13 2026, afternoon
const at = (iso: string) => new Date(iso);

function todo(title: string, extra: Partial<Todo> = {}): Todo {
  return { id: title, title, done: false, createdAt: '2026-12-01T00:00:00.000Z', source: 'local', ...extra };
}

describe('makeTodo', () => {
  it('trims the title and refuses a blank one', () => {
    expect(makeTodo({ title: '   ' })).toBeNull();
    const t = makeTodo({ title: '  Read ch. 4 ', notes: '  ', due: '2026-12-14', classId: 'c1' }, today)!;
    expect(t).toMatchObject({ title: 'Read ch. 4', done: false, source: 'local', due: '2026-12-14', classId: 'c1' });
    expect(t.notes).toBeUndefined();
    expect(t.createdAt).toBe(today.toISOString());
  });

  it('gives every item its own id', () => {
    const ids = new Set(Array.from({ length: 50 }, () => makeTodo({ title: 'x' }, today)!.id));
    expect(ids.size).toBe(50);
  });
});

describe('setDone', () => {
  it('stamps and clears the completion time', () => {
    const done = setDone(todo('a'), true, today);
    expect(done).toMatchObject({ done: true, completedAt: today.toISOString() });
    const open = setDone(done, false);
    expect(open.done).toBe(false);
    expect('completedAt' in open).toBe(false);
  });

  it('returns the same object when nothing changes', () => {
    const t = todo('a');
    expect(setDone(t, false)).toBe(t);
  });
});

describe('dates', () => {
  it('counts days by calendar day, not by hours', () => {
    expect(daysUntil('2026-12-13', today)).toBe(0);
    expect(daysUntil('2026-12-14', today)).toBe(1);
    expect(daysUntil('2026-12-10', today)).toBe(-3);
    expect(daysUntil('2027-01-01', today)).toBe(19);
  });

  it('labels due dates', () => {
    expect(dueLabel('2026-12-13', today)).toBe('Today');
    expect(dueLabel('2026-12-14', today)).toBe('Tomorrow');
    expect(dueLabel('2026-12-12', today)).toBe('Yesterday');
    expect(dueLabel('2026-12-10', today)).toBe('3 days late');
    expect(dueLabel('2026-12-18', today)).toBe('Fri');
    expect(dueLabel('2026-12-25', today)).toBe('Dec 25');
    expect(dueLabel('2027-01-04', today)).toBe('Jan 4, 2027');
  });
});

describe('order and groups', () => {
  const list = [
    todo('undated old', { createdAt: '2026-11-01T00:00:00.000Z' }),
    todo('undated new', { createdAt: '2026-12-10T00:00:00.000Z' }),
    todo('later', { due: '2027-01-10' }),
    todo('overdue', { due: '2026-12-11' }),
    todo('today', { due: '2026-12-13' }),
    todo('tomorrow', { due: '2026-12-14' }),
    todo('week', { due: '2026-12-20' }),
    todo('done early', { done: true, completedAt: '2026-12-02T00:00:00.000Z', due: '2026-12-01' }),
    todo('done late', { done: true, completedAt: '2026-12-12T00:00:00.000Z' }),
  ];

  it('puts open items first, soonest due first, undated after dated', () => {
    expect([...list].sort(compareTodos).map((t) => t.title)).toEqual([
      'overdue', 'today', 'tomorrow', 'week', 'later', 'undated old', 'undated new', 'done late', 'done early',
    ]);
  });

  it('sorts into sections and leaves out empty ones', () => {
    const groups = groupTodos(list, today);
    expect(groups.map((g) => [g.id, g.items.map((t) => t.title)])).toEqual([
      ['overdue', ['overdue']],
      ['today', ['today']],
      ['tomorrow', ['tomorrow']],
      ['week', ['week']],
      ['later', ['later']],
      ['undated', ['undated old', 'undated new']],
      ['done', ['done late', 'done early']],
    ]);
    expect(groupTodos([todo('x')], today).map((g) => g.title)).toEqual(['No date']);
    expect(groupTodos([], today)).toEqual([]);
  });

  it('counts open items', () => {
    expect(openCount(list)).toBe(7);
  });
});

describe('mergeImported (for a later Google Classroom import)', () => {
  it('adds new items, tagged with their source', () => {
    const out = mergeImported([todo('mine')], 'classroom', [{ externalId: 'cw1', title: 'Lab report', due: '2026-12-15', externalUrl: 'https://classroom.google.com/x' }], today);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ title: 'Lab report', source: 'classroom', externalId: 'cw1', due: '2026-12-15', done: false });
  });

  it('updates a known item without undoing the student’s check or notes, and never duplicates it', () => {
    const first = mergeImported([], 'classroom', [{ externalId: 'cw1', title: 'Lab', due: '2026-12-15' }], today);
    const checked = [{ ...setDone(first[0], true, today), notes: 'did it at lunch' }];
    const again = mergeImported(checked, 'classroom', [{ externalId: 'cw1', title: 'Lab report (revised)' }], at('2026-12-14T10:00:00Z'));
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ title: 'Lab report (revised)', done: true, notes: 'did it at lunch' });
    expect(again[0].due).toBeUndefined();
  });

  it('checks off an item the source says is turned in, and keeps items the source dropped', () => {
    const start = mergeImported([], 'classroom', [{ externalId: 'a', title: 'A' }, { externalId: 'b', title: 'B' }], today);
    const out = mergeImported(start, 'classroom', [{ externalId: 'a', title: 'A', done: true }], today);
    expect(out.map((t) => [t.externalId, t.done])).toEqual([['a', true], ['b', false]]);
  });

  it('does not match a local item that happens to share an id', () => {
    const out = mergeImported([todo('local', { externalId: 'x' })], 'classroom', [{ externalId: 'x', title: 'Remote' }], today);
    expect(out).toHaveLength(2);
  });
});
