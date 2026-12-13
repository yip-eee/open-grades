// GPA estimate: unweighted, weighted and UC, from this term's grades plus any past courses you add.
// Tap a course to try a different grade, change its credits, or say how it counts.
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { GpaMode } from '@/core/grades';
import { useSettings } from '@/storage/settings';
import { useTheme } from '@/theme';
import { useGpa, type GpaRow } from '@/features/gpa';
import { Button, Card, ListRow, Segmented, SectionLabel, TextButton, ToggleRow, READABLE } from '@/components/ui';

export default function GpaScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, current, past, currentGpa, pastGpa, total } = useGpa();
  const { setGpa } = useSettings.getState();
  const fmt = (v: number | null) => (v == null ? '—' : v.toFixed(2));
  const top = Math.max(...Object.values(settings.points)) + (settings.mode === 'unweighted' ? 0 : 1);
  const anyMock = current.some((r) => r.mocked);

  const courseRow = (r: GpaRow, last: boolean) => (
    <ListRow
      key={r.key}
      last={last}
      chevron
      onPress={() => router.push({ pathname: '/gpa-course', params: r.classId ? { classId: r.classId } : { pastId: r.pastId! } })}
      title={r.name}
      subtitle={`${r.credits} credits${r.level === 'exclude' ? ' · not counted' : r.level !== 'regular' ? ` · ${r.level === 'ap' ? 'AP' : r.level === 'ib' ? 'IB' : 'Honors'}` : ''}${r.mocked ? ` · mock (real ${r.realLetter ?? '—'})` : ''}`}
      right={
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{r.points == null ? '—' : r.points.toFixed(2)}</Text>
          <Text style={{ color: r.mocked ? t.accent : t.muted, fontSize: 14, fontWeight: '600' }}>{r.letter || '—'}</Text>
        </View>
      }
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={[styles.hero, { backgroundColor: t.card, paddingTop: Platform.OS === 'web' ? 12 : insets.top + 4, borderColor: t.border }]}>
        <View style={styles.heroTop}>
          <TextButton title="‹ Back" onPress={() => router.back()} />
          <Text style={[styles.title, { color: t.text }]}>GPA</Text>
          <View style={{ width: 56 }} />
        </View>
        <Segmented
          style={{ marginHorizontal: 16 }}
          value={settings.mode}
          onChange={(mode: GpaMode) => setGpa({ mode })}
          options={[
            { value: 'unweighted', label: 'Unweighted' },
            { value: 'weighted', label: 'Weighted' },
            { value: 'uc', label: 'UC' },
          ]}
        />
        <Text style={[styles.big, { color: t.text }]}>{fmt(total.gpa)}</Text>
        <Text style={[styles.caption, { color: t.muted }]}>
          {settings.mode === 'uc' ? 'UC GPA uses 10th and 11th grade A-G courses only. ' : ''}This is an unofficial estimate.
        </Text>
      </View>

      <ScrollView contentContainerStyle={[READABLE, { paddingTop: 16, paddingBottom: insets.bottom + 32 }]}>
        <Card>
          <ToggleRow title="Include current term" value={settings.includeCurrentTerm} onChange={(v) => setGpa({ includeCurrentTerm: v })} />
          <ListRow
            last
            chevron
            title={settings.plusMinus ? '+/- scale' : 'Regular scale'}
            right={`${Math.min(...Object.values(settings.points)).toFixed(2)} - ${top.toFixed(2)}`}
            onPress={() => router.push('/gpa-scale')}
          />
        </Card>

        <SectionLabel right={<Text style={[styles.sectionGpa, { color: t.text }]}>{fmt(currentGpa)} GPA</Text>}>Current term</SectionLabel>
        <Card>
          {current.length ? current.map((r, i) => courseRow(r, i === current.length - 1)) : <ListRow last title="No graded classes yet" />}
        </Card>

        {Object.entries(past).map(([term, rows]) => (
          <View key={term}>
            <SectionLabel right={<Text style={[styles.sectionGpa, { color: t.text }]}>{fmt(pastGpa(rows))} GPA</Text>}>{term}</SectionLabel>
            <Card>{rows.map((r, i) => courseRow(r, i === rows.length - 1))}</Card>
          </View>
        ))}

        <Card>
          <ListRow last tone="accent" title="Add a past course" onPress={() => router.push({ pathname: '/gpa-course', params: { newPast: '1' } })} />
        </Card>
        <Text style={[styles.note, { color: t.muted }]}>
          Past terms aren't read from the portal yet, so add earlier courses here to get a cumulative GPA.
        </Text>

        {anyMock && (
          <Pressable style={{ alignItems: 'center', padding: 12 }}>
            <Button
              kind="plain"
              title="Reset mock grades"
              onPress={() => {
                const courses = Object.fromEntries(Object.entries(settings.courses).map(([id, o]) => [id, { ...o, letter: undefined }]));
                setGpa({ courses });
              }}
            />
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingBottom: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  big: { fontSize: 88, lineHeight: 92, fontWeight: '800', letterSpacing: -3, marginTop: 10, paddingHorizontal: 20, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 12, paddingHorizontal: 20, marginTop: 4 },
  sectionGpa: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 12, marginHorizontal: 20, marginTop: -6, marginBottom: 12 },
});
