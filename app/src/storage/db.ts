// Local cache of grades and grade history (expo-sqlite). Nothing here leaves the phone.
import type { Snapshot } from '@/core/types';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY, term_id TEXT, name TEXT, teacher TEXT, period TEXT, room TEXT,
  letter TEXT, percent REAL, missing_count INTEGER, weighted INTEGER, categories_json TEXT
);
CREATE TABLE IF NOT EXISTS assignments (
  id TEXT, class_id TEXT, name TEXT, category TEXT, points REAL, max_points REAL,
  due_date TEXT, graded_date TEXT, grading_complete INTEGER, missing INTEGER, comment TEXT,
  first_seen_at TEXT, PRIMARY KEY (class_id, id)
);
CREATE TABLE IF NOT EXISTS grade_history (
  class_id TEXT, percent REAL, recorded_at TEXT
);
CREATE TABLE IF NOT EXISTS schedule (
  period TEXT, class_id TEXT, name TEXT, room TEXT, start TEXT, "end" TEXT, days_json TEXT
);
`;

export async function openDb(): Promise<void> {
  throw new Error('TODO: openDb (SQLite.openDatabaseAsync + run SCHEMA)');
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  throw new Error('TODO: loadSnapshot');
}

export async function saveSnapshot(_snapshot: Snapshot): Promise<void> {
  throw new Error('TODO: saveSnapshot (also append grade_history rows)');
}

export async function wipeAll(): Promise<void> {
  throw new Error('TODO: wipeAll (sign out and delete data)');
}
