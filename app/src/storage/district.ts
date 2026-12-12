// The school district the student picked. Saved on the phone (not secret: just which portal to use).
import { kv as Storage } from './kv';
import { normalizePortalUrl } from '@/core/districts';
import type { District } from '@/core/types';

const KEY = 'district-v1';

/** The chosen district, or null when the student hasn't picked one yet. */
export async function loadDistrict(): Promise<District | null> {
  const raw = await Storage.getItem(KEY);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<District>;
    const baseUrl = typeof d.baseUrl === 'string' ? normalizePortalUrl(d.baseUrl) : null;
    if (!baseUrl || typeof d.id !== 'string' || typeof d.name !== 'string') return null;
    return { id: d.id, name: d.name, portal: 'aeries', baseUrl, ...(d.ssoOnly ? { ssoOnly: true } : {}) };
  } catch {
    return null;
  }
}

export async function saveDistrict(d: District): Promise<void> {
  const baseUrl = normalizePortalUrl(d.baseUrl);
  if (!baseUrl) throw new Error('Not a valid https portal URL');
  await Storage.setItem(KEY, JSON.stringify({ ...d, baseUrl }));
}

export async function clearDistrict(): Promise<void> {
  await Storage.removeItem(KEY);
}
