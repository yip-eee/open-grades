// Attendance: a month calendar with marked days, and the list of absences and tardies below it.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { useAttendance, type AttendanceKind } from '@/features/attendance';
import { dayKey, sameDay } from '@/features/planner';
import { parseDay } from '@/components/class/weeks';
import { Card, ListRow, READABLE } from '@/components/ui';
import { loadSnapshot } from '@/storage/db';
import { useGrades } from '@/state/grades';
import type { AttendanceTotals } from '@/core/types';

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export default function AttendanceScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const records = useAttendance((s) => s.records);
  const today = new Date();
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [picked, setPicked] = useState<string | null>(null);
  const [totals, setTotals] = useState<AttendanceTotals | undefined>();
  const fetchedAt = useGrades((s) => s.fetchedAt);
  useEffect(() => {
    loadSnapshot()
      .then((snap) => setTotals(snap?.attendanceTotals))
      .catch(() => setTotals(undefined));
  }, [fetchedAt]);

  const colors: Record<AttendanceKind, string> = { absent: t.bad, tardy: t.warn, excused: '#2563EB', other: t.muted };
  const byDay = useMemo(() => {
    const m = new Map<string, AttendanceKind>();
    for (const r of records) if (!m.has(r.date) || r.kind === 'absent') m.set(r.date, r.kind);
    return m;
  }, [records]);

  const first = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: 42 }, (_, i) => i - first + 1);
  const isFutureMonth = month > today;
  const list = records
    .filter((r) => (picked ? r.date === picked : parseDay(r.date).getMonth() === month.getMonth() && parseDay(r.date).getFullYear() === month.getFullYear()))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={[styles.cal, { backgroundColor: t.background, paddingTop: insets.top + 8, borderColor: t.border }]}>
        <View style={READABLE}>
        <View style={styles.head}>
          <Text narrow style={[styles.title, { color: t.text }]}>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', gap: 22 }}>
            <Pressable hitSlop={10} onPress={() => { setPicked(null); setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1)); }}>
              <Text style={[styles.nav, { color: t.text }]}>‹</Text>
            </Pressable>
            <Pressable hitSlop={10} disabled={isFutureMonth} onPress={() => { setPicked(null); setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1)); }}>
              <Text style={[styles.nav, { color: isFutureMonth ? t.muted : t.text }]}>›</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.grid}>
          {DOW.map((d) => (
            <Text narrow key={d} style={[styles.dow, { color: t.muted }]}>{d}</Text>
          ))}
          {cells.map((n, i) => {
            if (n < 1 || n > days) return <View key={i} style={styles.cell} />;
            const d = new Date(month.getFullYear(), month.getMonth(), n);
            const key = dayKey(d);
            const kind = byDay.get(key);
            const isToday = sameDay(d, today);
            const future = d > today;
            return (
              <Pressable key={i} style={styles.cell} onPress={() => setPicked(picked === key ? null : key)}>
                <View style={[styles.num, kind && { backgroundColor: colors[kind] }, isToday && !kind && { borderWidth: 2, borderColor: t.text }, picked === key && { borderWidth: 2, borderColor: t.text }]}>
                  <Text style={{ color: kind ? '#FFFFFF' : future ? t.muted : t.text, fontSize: 16, fontWeight: isToday ? '800' : '400', opacity: future ? 0.5 : 1 }}>{n}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.legend}>
          {(['absent', 'tardy', 'excused'] as const).map((k) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={[styles.legendDot, { backgroundColor: colors[k] }]} />
              <Text style={{ color: t.muted, fontSize: 12, textTransform: 'capitalize' }}>{k}</Text>
            </View>
          ))}
        </View>
        </View>
      </View>
      <ScrollView contentContainerStyle={[READABLE, { paddingVertical: 16 }]}>
        {totals && <Text narrow style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, marginBottom: 6, marginHorizontal: 16 }}>SCHOOL YEAR</Text>}
        {totals && (
          <Card style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12 }}>
            {[
              ['Present', totals.presentPercent != null ? `${totals.presentPercent}%` : '—'],
              ['Excused', totals.daysExcused ?? '—'],
              ['Unexcused', totals.daysUnexcused ?? '—'],
              ['Tardies', totals.periodsTardy ?? '—'],
            ].map(([label, value]) => (
              <View key={String(label)} style={{ alignItems: 'center' }}>
                <Text style={{ color: t.text, fontSize: 22, fontWeight: '700' }}>{value}</Text>
                <Text narrow style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 }}>{String(label).toUpperCase()}</Text>
              </View>
            ))}
          </Card>
        )}
        <Card>
          {list.length === 0 ? (
            <ListRow last title={picked ? 'No attendance issues that day' : `No attendance issues in ${month.toLocaleDateString('en-US', { month: 'long' })}`} />
          ) : (
            list.map((r, i) => (
              <ListRow
                key={`${r.date}-${r.period ?? 'all'}-${i}`}
                last={i === list.length - 1}
                title={r.description ?? r.kind}
                subtitle={`${parseDay(r.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${r.period ? ` · Period ${r.period}` : ''}`}
                right={<View style={[styles.legendDot, { backgroundColor: colors[r.kind], width: 10, height: 10 }]} />}
              />
            ))
          )}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cal: { paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 10 },
  title: { fontSize: 22, fontWeight: '700' },
  nav: { fontSize: 26, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 },
  dow: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 11, fontWeight: '700', marginBottom: 4 },
  cell: { width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' },
  num: { width: 36, height: 36, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 6 },
  legendDot: { width: 8, height: 8 },
});
