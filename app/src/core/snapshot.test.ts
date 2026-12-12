import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { WebPortalCollector } from './adapters/aeries/collect';
import { buildSnapshot } from './snapshot';

const dir = path.join(__dirname, 'adapters', 'aeries', '__fixtures__');
const read = (f: string) => readFileSync(path.join(dir, f), 'utf8');

describe('web view collection and snapshots', () => {
  it('collects the summary and gradebooks sent by the web view', () => {
    const col = new WebPortalCollector();
    col.addSummary(read('class-summary.json'));
    col.addGradebook('1000001', read('gradebook-points.html'));
    col.addGradebook('1000002', '<html>broken</html>');
    col.addGradebook('999', read('gradebook-points.html')); // unknown gradebook: ignored
    const data = col.result()!;
    expect(data.classes).toHaveLength(7);
    expect(Object.keys(data.details)).toEqual([data.classes[0].id]);
    expect(data.failedClassIds).toHaveLength(6);
  });

  it('keeps old assignments for classes whose gradebook failed', () => {
    const col = new WebPortalCollector();
    col.addSummary(read('class-summary.json'));
    col.addGradebook('1000001', read('gradebook-points.html'));
    const first = buildSnapshot(col.result()!, null, 't1');
    expect(first.classes[0].weighted).toBe(false);
    expect(first.assignments.every((a) => a.classId === first.classes[0].id)).toBe(true);

    const col2 = new WebPortalCollector();
    col2.addSummary(read('class-summary.json')); // this time every gradebook fails
    const second = buildSnapshot(col2.result()!, first, 't2');
    expect(second.assignments).toEqual(first.assignments);
    expect(second.classes[0].categories).toEqual(first.classes[0].categories);
  });
});
