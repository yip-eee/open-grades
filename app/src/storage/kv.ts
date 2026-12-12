// Key-value storage for settings on iOS and Android (SQLite). Web uses kv.web.ts.
import Storage from 'expo-sqlite/kv-store';
import type { StateStorage } from 'zustand/middleware';

export const kv: StateStorage = Storage;
