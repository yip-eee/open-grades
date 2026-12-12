// Device registry. Holds ONLY: push token, platform, timestamps. No names, districts, grades or IPs.
// Uses Node's built-in SQLite (node:sqlite), so there are no native dependencies.

export type Platform = 'ios' | 'android';

export interface Device {
  token: string;
  platform: Platform;
  createdAt: string;
  lastNudgedAt: string | null;
}

export interface DeviceStore {
  upsert(token: string, platform: Platform): void;
  remove(token: string): void;
  /** Devices whose last nudge is older than the interval, oldest first. */
  due(intervalMinutes: number, limit: number): Device[];
  markNudged(tokens: string[]): void;
}

export function openStore(_path: string): DeviceStore {
  // TODO: new DatabaseSync(path); CREATE TABLE devices (token TEXT PRIMARY KEY, platform TEXT, created_at TEXT, last_nudged_at TEXT)
  throw new Error('TODO: openStore');
}
