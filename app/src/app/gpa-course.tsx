// One course on the GPA screen: try a different grade, change credits, or choose how it counts.
// Also used to add or edit a past course.
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lettersByCutoff } from '@/core/grades';
import { useSettings, type GpaLevelChoice, type PastCourse } from '@/storage/settings';
import { useTheme } from '@/theme';
import { LEVEL_LABELS } from '@/features/gpa';
import { useDisplayClass } from '@/components/grades/colors';
import { Button, Card, Field, ListRow, SectionLabel, SheetHeader, Stepper, TextButton, READABLE } from '@/components/ui';

const LEVELS: GpaLevelChoice[] = ['auto', 'regular', 'honors', 'ap', 'ib', 'exclude'];

export default function GpaCourseScreen() {
  const { classId, pastId, newPast } = useLocalSearchParams<{ classId?: string; pastId?: string; newPast?: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const g = useSettings((s) => s.gpa);
  const { setGpa, setGpaCourse } = useSettings.getState();
  const cls = useDisplayClass(classId);
  const existing = g.pastCourses.find((p) => p.id === pastId);

  const isPast = !!newPast || !!existing;
  const override = classId ? g.courses[classId] ?? {} : {};
  const [past, setPast] = useState<PastCourse>(
    existing ?? { id: `past-${Date.now()}`, name: '', term: '9th Grade Fall', letter: 'A', credits: g.defaultCredits, level: 'auto', gradeLevel: 9 },
  );

  const letter = isPast ? past.letter : override.letter ?? cls?.letter ?? '';
  const credits = isPast ? past.credits : override.credits ?? g.defaultCredits;
  const level = isPast ? past.level : override.level ?? 'auto';
  const set = (patch: { letter?: string; credits?: number; level?: GpaLevelChoice }) => {
    if (isPast) setPast({ ...past, ...patch });
    else if (classId) setGpaCourse(classId, patch);
  };
  const savePast = () => {
    if (!past.name.trim()) return;
    setGpa({ pastCourses: [...g.pastCourses.filter((p) => p.id !== past.id), past] });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ paddingTop: Platform.OS === 'android' ? insets.top : 0 }}>
        <SheetHeader
          left={isPast ? <TextButton title="Cancel" onPress={() => router.back()} /> : undefined}
          title={isPast ? (existing ? 'Past course' : 'Add past course') : cls?.title}
          right={<TextButton title={isPast ? 'Save' : 'Done'} bold onPress={isPast ? savePast : () => router.back()} />}
        />
      </View>
      <ScrollView contentContainerStyle={[READABLE, { paddingBottom: insets.bottom + 24 }]}>
        {isPast && (
          <Card>
            <Field label="Course name" value={past.name} onChangeText={(name) => setPast({ ...past, name })} placeholder="e.g. Biology" />
            <Field label="Term" value={past.term} onChangeText={(term) => setPast({ ...past, term })} />
            <ListRow last title="Grade level" right={<Stepper value={past.gradeLevel ?? 9} min={6} max={12} onChange={(gradeLevel) => setPast({ ...past, gradeLevel })} />} />
          </Card>
        )}

        <SectionLabel>{isPast ? 'Grade' : `Grade${cls?.letter ? ` (real: ${cls.letter})` : ''}`}</SectionLabel>
        <View style={styles.chips}>
          {lettersByCutoff().map((l) => (
            <Pressable key={l.letter} onPress={() => set({ letter: l.letter })} style={[styles.chip, { borderColor: t.border }, letter === l.letter && { backgroundColor: t.accent, borderColor: t.accent }]}>
              <Text style={{ color: letter === l.letter ? t.onAccent : t.text, fontWeight: '600' }}>{l.letter}</Text>
            </Pressable>
          ))}
        </View>

        <Card>
          <ListRow last title="Credits" right={<Stepper value={credits} min={0} max={20} step={0.5} onChange={(c) => set({ credits: c })} />} />
        </Card>

        <SectionLabel>Counts as</SectionLabel>
        <Card>
          {LEVELS.map((l, i) => (
            <ListRow key={l} last={i === LEVELS.length - 1} title={LEVEL_LABELS[l]} onPress={() => set({ level: l })} right={level === l ? <Text style={{ color: t.accent, fontSize: 18 }}>✓</Text> : undefined} />
          ))}
        </Card>

        {!isPast && classId && override.letter && (
          <Button kind="plain" title="Back to the real grade" onPress={() => setGpaCourse(classId, { letter: undefined })} />
        )}
        {existing && (
          <Button
            kind="plain"
            title="Delete this course"
            onPress={() => {
              setGpa({ pastCourses: g.pastCourses.filter((p) => p.id !== existing.id) });
              router.back();
            }}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 16, marginBottom: 16 },
  chip: { borderWidth: 1, borderRadius: 16, minWidth: 44, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7 },
});
