// Chart view: class grade after each graded assignment, and each category's percent. Plain Views, no chart library.
import { useEffect, useMemo, useState } from 'react';
import { useClassInk, type ClassInk } from './ink';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { loadGradeHistory, type GradePoint } from '@/storage/db';
import { classGrade, classPercent } from '@/core/grades';
import type { Assignment, Category } from '@/core/types';
import { formatPercent } from '@/components/grades/colors';
import { parseDay, shortDate } from './weeks';

/** The portal's class percent at each refresh (saved by storage/db.ts). */
function useHistory(classId: string): GradePoint[] {
  const [points, setPoints] = useState<GradePoint[]>([]);
  useEffect(() => {
    loadGradeHistory()
      .then((all) => setPoints(all.filter((p) => p.classId === classId)))
      .catch(() => setPoints([]));
  }, [classId]);
  return points;
}

export function GradeChart({ classId, assignments, categories }: { classId: string; assignments: Assignment[]; categories: Category[] }) {
  const ink = useClassInk();
  const styles = useMemo(() => makeStyles(ink), [ink]);
  const history = useHistory(classId);
  const dated = assignments
    .filter((a) => a.points != null && (a.gradedDate ?? a.dueDate))
    .sort((a, b) => (a.gradedDate ?? a.dueDate ?? '').localeCompare(b.gradedDate ?? b.dueDate ?? ''));

  // grade after each assignment = grade from everything graded up to that point
  const points = dated.map((a, i) => ({ a, pct: classPercent(dated.slice(0, i + 1), categories) }));
  const values = points.map((p) => p.pct).filter((v): v is number => v != null);
  const lo = Math.max(0, Math.floor(Math.min(...values, 100) / 5) * 5 - 5);
  const hi = Math.max(100, Math.ceil(Math.max(...values, 0) / 5) * 5);
  const breakdown = classGrade(assignments, categories).categories;

  if (!values.length) return <Text style={styles.note}>No graded assignments yet.</Text>;

  return (
    <View style={{ padding: 18, gap: 22 }}>
      <View>
        <Text narrow style={styles.h}>GRADE OVER TIME</Text>
        <View style={styles.plot}>
          <View style={styles.axis}>
            <Text style={styles.tick}>{hi}%</Text>
            <Text style={styles.tick}>{Math.round((hi + lo) / 2)}%</Text>
            <Text style={styles.tick}>{lo}%</Text>
          </View>
          <View style={styles.bars}>
            {points.map(({ a, pct }) => (
              <View key={a.id} style={styles.barSlot}>
                <View style={[styles.bar, { height: `${Math.max(2, (((pct ?? lo) - lo) / (hi - lo)) * 100)}%` }]} />
              </View>
            ))}
          </View>
        </View>
        <View style={styles.dates}>
          <Text style={styles.tick}>{shortDate(parseDay(dated[0].gradedDate ?? dated[0].dueDate!))}</Text>
          <Text style={styles.tick}>{shortDate(parseDay(dated[dated.length - 1].gradedDate ?? dated[dated.length - 1].dueDate!))}</Text>
        </View>
      </View>

      {history.length >= 2 && <HistoryLine points={history} />}

      <View style={{ gap: 10 }}>
        <Text narrow style={styles.h}>BY CATEGORY</Text>
        {breakdown.map((c) => (
          <View key={c.name}>
            <View style={styles.catRow}>
              <Text style={styles.catName}>
                {c.name}
                {c.weight != null ? `  ·  ${Math.round(c.effectiveWeight)}% of grade` : ''}
              </Text>
              <Text style={styles.catName}>{formatPercent(c.percent, 1)}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.min(100, c.percent ?? 0)}%` }]} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Grade at each refresh, as a row of dots joined by height. */
function HistoryLine({ points }: { points: GradePoint[] }) {
  const ink = useClassInk();
  const styles = useMemo(() => makeStyles(ink), [ink]);
  const recent = points.slice(-40);
  const vals = recent.map((p) => p.percent);
  const lo = Math.floor(Math.min(...vals)) - 1;
  const hi = Math.ceil(Math.max(...vals)) + 1;
  const first = new Date(recent[0].recordedAt);
  const last = new Date(recent[recent.length - 1].recordedAt);
  return (
    <View>
      <Text style={styles.h}>Grade at each refresh</Text>
      <View style={[styles.plot, { height: 120 }]}>
        <View style={styles.axis}>
          <Text style={styles.tick}>{hi}%</Text>
          <Text style={styles.tick}>{lo}%</Text>
        </View>
        <View style={[styles.bars, { alignItems: 'stretch' }]}>
          {recent.map((p, i) => (
            <View key={i} style={{ flex: 1, justifyContent: 'flex-end' }}>
              <View style={[styles.point, { marginBottom: `${((p.percent - lo) / (hi - lo)) * 100}%` }]} />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.dates}>
        <Text style={styles.tick}>{first.getMonth() + 1}/{first.getDate()}</Text>
        <Text style={styles.tick}>{last.getMonth() + 1}/{last.getDate()}</Text>
      </View>
    </View>
  );
}

const makeStyles = (ink: ClassInk) =>
  StyleSheet.create({
  point: { width: 6, height: 6, backgroundColor: ink.mark, alignSelf: 'center', marginTop: -3 },
  h: { color: ink.fg, fontWeight: '700', fontSize: 14, letterSpacing: 1.2, marginBottom: 10 },
  note: { color: ink.fg, padding: 24, textAlign: 'center' },
  plot: { flexDirection: 'row', height: 170 },
  axis: { justifyContent: 'space-between', paddingRight: 6 },
  tick: { color: ink.sub, fontSize: 11 },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: ink.line },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { backgroundColor: ink.mark, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 34, marginTop: 4 },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  catName: { color: ink.fg, fontSize: 13, fontWeight: '600' },
  track: { height: 8, borderRadius: 2, backgroundColor: ink.soft },
  fill: { height: 8, borderRadius: 2, backgroundColor: ink.mark },
});
