// Local cache of grades so the app opens instantly and works offline. Nothing here leaves the phone.
// Stored in the app's private key-value store (SQLite on phones, localStorage on web; see kv.ts).
import { kv as Storage } from './kv';
import type { Snapshot } from '@/core/types';

const SNAPSHOT_KEY = 'snapshot-v1';
const HISTORY_KEY = 'grade-history-v1';
const MAX_HISTORY = 2000;

export interface GradePoint {
  classId: string;
  percent: number;
  recordedAt: string;
}

export async function openDb(): Promise<void> {
  // The key-value store opens lazily; kept for callers that expect it.
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  const raw = await Storage.getItem(SNAPSHOT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Snapshot;
  } catch {
    return null;
  }
}

export async function saveSnapshot(snapshot: Snapshot): Promise<void> {
  await Storage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  // Keep a small history of class percents for trend charts.
  const history = await loadGradeHistory();
  const last = new Map<string, number>();
  for (const p of history) last.set(p.classId, p.percent);
  for (const c of snapshot.classes) {
    if (c.percent == null || last.get(c.id) === c.percent) continue;
    history.push({ classId: c.id, percent: c.percent, recordedAt: snapshot.fetchedAt });
  }
  await Storage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_HISTORY)));
}

/** Class percents over time, oldest first: one point each time a class's grade changed. */
export async function loadGradeHistory(classId?: string): Promise<GradePoint[]> {
  const raw = await Storage.getItem(HISTORY_KEY);
  try {
    const all = raw ? (JSON.parse(raw) as GradePoint[]) : [];
    return classId ? all.filter((p) => p.classId === classId) : all;
  } catch {
    return [];
  }
}

export async function wipeAll(): Promise<void> {
  await Storage.removeItem(SNAPSHOT_KEY);
  await Storage.removeItem(HISTORY_KEY);
}
