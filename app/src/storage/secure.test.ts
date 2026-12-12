import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  getItemAsync: async (k: string) => store.get(k) ?? null,
  deleteItemAsync: async (k: string) => void store.delete(k),
}));

const { saveCredentials, loadCredentials } = await import('./secure');

describe('saved sign-in', () => {
  beforeEach(() => store.clear());

  it('is only handed out for the portal it was typed into', async () => {
    await saveCredentials({ kind: 'password', username: 'kid@school.org', password: 'pw' }, 'https://a.aeries.net/student/');
    expect(await loadCredentials('https://a.aeries.net/student')).toEqual({ kind: 'password', username: 'kid@school.org', password: 'pw' });
    expect(await loadCredentials('https://A.aeries.net/student')).not.toBeNull();
    expect(await loadCredentials('https://evil.example.com/student')).toBeNull();
    expect(await loadCredentials('https://a.aeries.net/parent')).toBeNull();
    expect(await loadCredentials()).not.toBeNull(); // "is anyone signed in?" check
  });

  it('keeps working for sign-ins saved before the portal was recorded', async () => {
    store.set('portal-credentials-v1', JSON.stringify({ kind: 'sso', username: 'kid@school.org' }));
    expect(await loadCredentials('https://a.aeries.net/student')).toEqual({ kind: 'sso', username: 'kid@school.org' });
  });
});
