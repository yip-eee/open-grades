// Assignment details: score, dates, teacher comment, and how much it moves the class grade.
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assignmentImpact } from '@/core/grades';
import type { Assignment } from '@/core/types';
import { useGrades } from '@/state/grades';
import { useTheme } from '@/theme';
import { useDisplayClass } from '@/components/grades/colors';
import { scoreText } from '@/components/class/AssignmentRow';
import { parseDay } from '@/components/class/weeks';
import { Card, ListRow, SheetHeader, TextButton, READABLE } from '@/components/ui';
import { mailto, teacherEmail } from '@/features/changes';

const EMPTY: never[] = [];
const longDate = (iso?: string) =>
  iso ? parseDay(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export default function AssignmentScreen() {
  const { classId, id } = useLocalSearchParams<{ classId: string; id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const cls = useDisplayClass(classId);
  const all = useGrades((s) => s.assignments[classId] ?? EMPTY) as Assignment[];
  const categories = useGrades((s) => s.categories[classId]) ?? cls?.categories ?? EMPTY;
  const a = all.find((x) => x.id === id);
  if (!a) return null;

  const s = scoreText(a);
  const ink = cls?.ink ?? t.background;
  const impact = assignmentImpact(all, categories, a.id);
  const status = a.excused ? 'Excused' : a.missing ? 'Missing' : a.points == null ? 'Not graded yet' : a.gradingComplete ? 'Graded' : 'Grading in progress';

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ paddingTop: Platform.OS === 'android' ? insets.top : 0, backgroundColor: cls?.swatch ?? t.text }}>
        <SheetHeader color={ink} title={cls?.title} right={<TextButton title="Done" color={ink} bold onPress={() => router.back()} />} />
        <View style={styles.hero}>
          <Text narrow style={[styles.name, { color: ink }]}>{a.name}</Text>
          <Text style={[styles.score, { color: ink }]}>
            {s.pct}
            {s.pts ? <Text style={styles.pts}>   {s.pts}</Text> : null}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={[READABLE, { paddingVertical: 16, paddingBottom: insets.bottom + 24 }]}>
        <Card>
          <ListRow title="Category" right={a.category || '—'} />
          <ListRow title="Status" right={status} />
          <ListRow title="Due" right={longDate(a.dueDate)} />
          <ListRow title="Graded" right={longDate(a.gradedDate)} />
          {a.extraCredit && <ListRow title="Extra credit" right="Yes" />}
          <ListRow
            last
            title="Effect on class grade"
            right={
              <Text style={{ color: impact == null ? t.muted : impact >= 0 ? t.good : t.bad, fontSize: 15, fontWeight: '600' }}>
                {impact == null ? '—' : `${impact >= 0 ? '+' : ''}${impact.toFixed(2)}%`}
              </Text>
            }
          />
        </Card>
        <Card>
          <ListRow
            last
            tone="accent"
            title="Email teacher about this"
            onPress={() =>
              Linking.openURL(
                mailto(teacherEmail(cls), `${cls?.name ?? 'Class'}: ${a.name}`, `Hi${cls?.teacher ? ` ${cls.teacher}` : ''},\n\nI have a question about "${a.name}" (${s.pts || s.pct}).\n\n`),
              )
            }
          />
        </Card>
        {a.comment ? (
          <Card style={{ padding: 16 }}>
            <Text narrow style={{ color: t.muted, fontSize: 13, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 }}>TEACHER COMMENT</Text>
            <Text style={{ color: t.text, fontSize: 16 }}>{a.comment}</Text>
          </Card>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 18, gap: 6 },
  name: { fontSize: 26, fontWeight: '700' },
  score: { fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pts: { fontSize: 17, fontWeight: '600' },
});
