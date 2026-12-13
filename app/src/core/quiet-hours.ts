// Quiet hours ("22:00" to "07:00"): alerts that come in during them wait until they end.

export interface QuietHours {
  start: string; // "HH:MM", local time
  end: string;
}

function minutes(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * When quiet hours that are on now end, or null when `now` is outside them (or they're not set,
 * unreadable, or start and end are the same time).
 */
export function quietHoursEnd(q: QuietHours | undefined, now = new Date()): Date | null {
  if (!q) return null;
  const a = minutes(q.start);
  const b = minutes(q.end);
  if (a == null || b == null || a === b) return null;
  const t = now.getHours() * 60 + now.getMinutes();
  const inside = a < b ? t >= a && t < b : t >= a || t < b;
  if (!inside) return null;
  const end = new Date(now);
  end.setHours(Math.floor(b / 60), b % 60, 0, 0);
  if (end <= now) end.setDate(end.getDate() + 1); // overnight: ends tomorrow morning
  return end;
}
