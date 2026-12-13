import * as Notifications from 'expo-notifications';
import type { AttendanceRecord, GradeChange, SchoolClass } from '@/core/types';
import { quietHoursEnd } from '@/core/quiet-hours';
import { useSettings } from '@/storage/settings';

/**
 * Shows now, or (during quiet hours) when they end: an alert that came in at night is held until
 * morning instead of being dropped.
 */
function triggerFor(q: { start: string; end: string } | undefined): Notifications.NotificationTriggerInput {
  const end = quietHoursEnd(q);
  return end ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: end } : null;
}

/** Shows one local notification per changed class, respecting the user's alert rules. */
export async function notifyChanges(changes: GradeChange[], classes: SchoolClass[]): Promise<void> {
  const { alerts, classes: prefs } = useSettings.getState();
  if (!alerts.enabled || changes.length === 0) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  const byClass = new Map<string, GradeChange[]>();
  for (const c of changes) byClass.set(c.classId, [...(byClass.get(c.classId) ?? []), c]);

  for (const [classId, list] of byClass) {
    if (prefs[classId]?.notify === false) continue;
    const cls = classes.find((c) => c.id === classId);
    const grade = list.find((c) => c.kind === 'class-grade-changed');
    if (grade && grade.after != null) {
      if (alerts.onlyBelowPercent != null && grade.after >= alerts.onlyBelowPercent) continue;
      if (alerts.minChangePercent != null && grade.before != null && Math.abs(grade.after - grade.before) < alerts.minChangePercent) continue;
    }
    const name = prefs[classId]?.nickname ?? cls?.name ?? 'A class';
    const scores = list.filter((c) => c.kind === 'new-score' || c.kind === 'score-changed').length;
    const body = grade?.after != null
      ? `Now ${grade.after.toFixed(1)}%${scores ? ` · ${scores} new score${scores > 1 ? 's' : ''}` : ''}`
      : `${scores || list.length} update${(scores || list.length) > 1 ? 's' : ''}`;
    await Notifications.scheduleNotificationAsync({
      content: { title: name, body, data: { classId } },
      trigger: triggerFor(alerts.quietHours),
    });
  }
}

/** One alert per new absence or tardy, when attendance alerts are on (settings.alerts.attendance). */
export async function notifyAttendance(records: AttendanceRecord[], classes: SchoolClass[]): Promise<void> {
  const { alerts, classes: prefs } = useSettings.getState();
  const enabled = (alerts as { attendance?: boolean }).attendance ?? true;
  if (!alerts.enabled || !enabled || records.length === 0) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;
  for (const r of records.slice(0, 5)) {
    const cls = classes.find((c) => c.id === r.classId);
    const name = (r.classId && prefs[r.classId]?.nickname) ?? cls?.name ?? (r.period ? `Period ${r.period}` : 'School');
    const what = r.kind === 'tardy' ? 'Tardy' : 'Absent';
    const day = new Date(`${r.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    await Notifications.scheduleNotificationAsync({
      trigger: triggerFor(alerts.quietHours),
      content: { title: `${what}: ${name}`, body: `${day}${r.code ? ` · code ${r.code}` : ''}${r.description ? ` · ${r.description}` : ''}`, data: { kind: 'attendance', date: r.date } },
    });
  }
}
