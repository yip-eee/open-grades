// Add a mock assignment, and work out "what do I need?" for a target grade or a final exam.
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { applyChanges, classGrade, finalExamNeeded, lettersByCutoff, scoreNeeded, whatIf, type WhatIfChange } from '@/core/grades';
import type { Assignment } from '@/core/types';
import { useGrades } from '@/state/grades';
import { MOCK_PREFIX, useWhatIf } from '@/state/whatif';
import { useTheme } from '@/theme';
import { formatPercent, useDisplayClass } from '@/components/grades/colors';
import { Button, Card, Field, SectionLabel, SheetHeader, TextButton, READABLE } from '@/components/ui';

const EMPTY: never[] = [];
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

export default function MockAssignmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const cls = useDisplayClass(id);
  const assignments = useGrades((s) => s.assignments[id] ?? EMPTY) as Assignment[];
  const categories = useGrades((s) => s.categories[id]) ?? cls?.categories ?? EMPTY;
  const changes = useWhatIf((s) => s.changes[id] ?? EMPTY);

  const catNames = useMemo(() => classGrade(assignments, categories).categories.map((c) => c.name), [assignments, categories]);
  const [name, setName] = useState('Mock assignment');
  const [category, setCategory] = useState(catNames[0] ?? '');
  const [points, setPoints] = useState('');
  const [max, setMax] = useState('100');
  const [target, setTarget] = useState(90);
  const [finalWeight, setFinalWeight] = useState('20');

  const current = whatIf(assignments, categories, changes);
  const p = num(points);
  const m = num(max);
  const valid = Number.isFinite(p) && Number.isFinite(m) && m >= 0;
  const after = valid ? whatIf(assignments, categories, [...changes, { id: '__preview__', category, points: p, maxPoints: m, gradingComplete: true }]) : null;
  const needed = Number.isFinite(m) && m > 0 ? scoreNeeded(applyAll(assignments, changes), categories, { category, maxPoints: m }, target) : null;
  const fw = num(finalWeight);
  const finalNeed = current != null && Number.isFinite(fw) ? finalExamNeeded(current, target, fw) : null;

  const targets = lettersByCutoff().filter((l) => l.cutoff >= 60).slice(0, 10);

  const save = () => {
    useWhatIf.getState().upsert(id, {
      id: `${MOCK_PREFIX}${Date.now()}`,
      classId: id,
      name: name.trim() || 'Mock assignment',
      category,
      points: p,
      maxPoints: m,
      gradingComplete: true,
      dueDate: new Date().toISOString().slice(0, 10),
    });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: Platform.OS === 'android' ? insets.top : 0 }}>
        <SheetHeader
          left={<TextButton title="Cancel" onPress={() => router.back()} />}
          title="What if…"
          right={<TextButton title="Add" bold onPress={save} />}
        />
      </View>
      <ScrollView contentContainerStyle={[READABLE, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Text style={[styles.lead, { color: t.muted }]}>{cls?.title}</Text>
        <Card>
          <Field label="Name" value={name} onChangeText={setName} />
          <View style={styles.chips}>
            {catNames.map((c) => (
              <Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, { borderColor: t.border }, category === c && { backgroundColor: t.accent, borderColor: t.accent }]}>
                <Text style={{ color: category === c ? t.onAccent : t.text, fontSize: 14 }}>{c}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <Field label="Points earned" keyboardType="decimal-pad" value={points} onChangeText={setPoints} placeholder="e.g. 45" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Out of" keyboardType="decimal-pad" value={max} onChangeText={setMax} />
            </View>
          </View>
        </Card>
        <Card style={{ padding: 16 }}>
          <Text style={[styles.result, { color: t.text }]}>
            {formatPercent(current, 1)}  →  {formatPercent(after ?? current, 1)}
          </Text>
          <Text style={[styles.caption, { color: t.muted }]}>Class grade now, and with this assignment</Text>
        </Card>

        <SectionLabel>What do I need?</SectionLabel>
        <View style={[styles.chips, { marginHorizontal: 12 }]}>
          {targets.map((l) => (
            <Pressable key={l.letter} onPress={() => setTarget(l.cutoff)} style={[styles.chip, { borderColor: t.border }, target === l.cutoff && { backgroundColor: t.accent, borderColor: t.accent }]}>
              <Text style={{ color: target === l.cutoff ? t.onAccent : t.text, fontSize: 14 }}>
                {l.letter} ({l.cutoff}%)
              </Text>
            </Pressable>
          ))}
        </View>
        <Card style={{ padding: 16, gap: 6 }}>
          {needed == null ? (
            <Text style={{ color: t.muted }}>This assignment can't change the grade (check the category and points).</Text>
          ) : needed.points === 0 ? (
            <Text style={{ color: t.text, fontSize: 16 }}>You keep {letterAt(target)} even with a 0 on it.</Text>
          ) : needed.achievable ? (
            <Text style={{ color: t.text, fontSize: 16 }}>
              You need <Text style={{ fontWeight: '800' }}>{needed.points.toFixed(1)} / {m}</Text> ({needed.percent.toFixed(1)}%) in {category} to get {letterAt(target)}.
            </Text>
          ) : (
            <Text style={{ color: t.bad, fontSize: 16 }}>
              Out of reach on this one: it would take {needed.percent.toFixed(0)}%. Full marks gets you {needed.ifPerfect.toFixed(1)}%.
            </Text>
          )}
          {needed && <Text style={[styles.caption, { color: t.muted }]}>A 0 gives {needed.ifZero.toFixed(1)}%, full marks gives {needed.ifPerfect.toFixed(1)}%.</Text>}
        </Card>

        <SectionLabel>Final exam</SectionLabel>
        <Card>
          <Field label="Final is worth (% of semester grade)" keyboardType="decimal-pad" value={finalWeight} onChangeText={setFinalWeight} />
          <View style={{ padding: 16 }}>
            <Text style={{ color: t.text, fontSize: 16 }}>
              {finalNeed == null
                ? 'Enter a weight between 1 and 100.'
                : finalNeed <= 0
                  ? `You keep ${letterAt(target)} whatever you get on the final.`
                  : finalNeed > 100
                    ? `You'd need ${finalNeed.toFixed(1)}% on the final, so ${letterAt(target)} is out of reach.`
                    : `You need ${finalNeed.toFixed(1)}% on the final to get ${letterAt(target)}.`}
            </Text>
          </View>
        </Card>
        <Button title="Add mock assignment" onPress={save} disabled={!valid} style={{ marginHorizontal: 16 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function letterAt(cutoff: number): string {
  return lettersByCutoff().find((l) => l.cutoff === cutoff)?.letter ?? `${cutoff}%`;
}

// scoreNeeded works on a plain list, so bake the current what-if edits in first.
function applyAll(assignments: Assignment[], changes: WhatIfChange[]) {
  return applyChanges(assignments, changes);
}

const styles = StyleSheet.create({
  lead: { textAlign: 'center', marginBottom: 12, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  result: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  caption: { fontSize: 13, textAlign: 'center', marginTop: 4 },
});
