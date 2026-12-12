// Key-value storage for settings on web.
import type { StateStorage } from 'zustand/middleware';

export const kv: StateStorage = globalThis.localStorage;
