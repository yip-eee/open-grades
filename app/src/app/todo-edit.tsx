// New or existing to-do: title, optional due date, optional class, notes. Saved on the phone only.
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { useTodos } from '@/storage/todos';
import { addDays, dayKey, parseDayKey } from '@/core/todos';
import { useDisplayClasses } from '@/components/grades/colors';
import { Button, Card, Field, READABLE, SheetHeader, TextButton } from '@/components/ui';

export default function TodoEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const existing = useTodos((s) => (id ? s.todos.find((x) => x.id === id) : undefined));
  const allClasses = useDisplayClasses(true);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [due, setDue] = useState<string | undefined>(existing?.due);
  const [classId, setClassId] = useState<string | undefined>(existing?.classId);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const ok = !!title.trim();

  const today = addDays(new Date(), 0);
  const quick: { label: string; value?: string }[] = [
    { label: 'None' },
    { label: 'Today', value: dayKey(today) },
    { label: 'Tomorrow', value: dayKey(addDays(today, 1)) },
    { label: 'Next week', value: dayKey(addDays(today, 7)) },
  ];

  const save = () => {
    if (!ok) return;
    const fields = { title, due: due ?? '', classId: classId ?? '', notes };
    if (existing) useTodos.getState().update(existing.id, fields);
    else useTodos.getState().add({ title, due, classId, notes });
    router.back();
  };

  const remove = () => {
    if (existing) useTodos.getState().remove(existing.id);
    router.back();
  };

  // The item was deleted elsewhere while this sheet was open.
  if (id && !existing) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, paddingTop: Platform.OS === 'android' ? insets.top : 0 }}>
        <SheetHeader left={<TextButton title="Close" onPress={() => router.back()} />} title="To-do" />
        <Text style={{ color: t.muted, textAlign: 'center', padding: 24 }}>This item was deleted.</Text>
      </View>
    );
  }

  // Hidden classes stay out of the picker, unless this item is already linked to one.
  const classList = allClasses.filter((c) => !c.prefs.hidden || c.id === classId);
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ paddingTop: Platform.OS === 'android' ? insets.top : 0 }}>
        <SheetHeader
          left={<TextButton title="Cancel" onPress={() => router.back()} />}
          title={existing ? 'To-do' : 'New to-do'}
          right={<TextButton title={existing ? 'Save' : 'Add'} bold onPress={save} color={ok ? undefined : t.muted} />}
        />
      </View>
      <ScrollView contentContainerStyle={[READABLE, { paddingTop: 8, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Card>
          <Field label="To-do" value={title} onChangeText={setTitle} placeholder="Read chapter 4, lab write-up…" autoFocus={!existing} returnKeyType="done" onSubmitEditing={save} />
          <Section title="Due">
            <View style={styles.chips}>
              {quick.map((q) => (
                <Chip key={q.label} label={q.label} on={due === q.value} onPress={() => setDue(q.value)} />
              ))}
            </View>
            {due && (
              <View style={styles.dateRow}>
                <Pressable onPress={() => setDue(dayKey(addDays(parseDayKey(due), -1)))} hitSlop={10} accessibilityRole="button" accessibilityLabel="One day earlier">
                  <Text style={[styles.arrow, { color: t.text }]}>‹</Text>
                </Pressable>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{parseDayKey(due).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</Text>
                <Pressable onPress={() => setDue(dayKey(addDays(parseDayKey(due), 1)))} hitSlop={10} accessibilityRole="button" accessibilityLabel="One day later">
                  <Text style={[styles.arrow, { color: t.text }]}>›</Text>
                </Pressable>
              </View>
            )}
          </Section>
          <Section title="Class" last>
            {classList.length ? (
              <View style={styles.chips}>
                <Chip label="None" on={!classId} onPress={() => setClassId(undefined)} />
                {classList.map((c) => (
                  <Chip key={c.id} label={c.title} on={classId === c.id} swatch={c.swatch} onPress={() => setClassId(c.id)} />
                ))}
              </View>
            ) : (
              <Text style={{ color: t.muted, fontSize: 13 }}>Your classes show up here once you're signed in.</Text>
            )}
          </Section>
        </Card>
        <Card>
          <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline style={{ minHeight: 64, textAlignVertical: 'top' }} />
        </Card>
        {existing && (
          <View style={{ marginHorizontal: 16, gap: 10 }}>
            <Pressable
              onPress={() => {
                useTodos.getState().toggle(existing.id);
                router.back();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.outline, { borderColor: t.text, opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{existing.done ? 'Mark as not done' : 'Mark as done'}</Text>
            </Pressable>
            <Button kind="danger" title="Delete" onPress={remove} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** A titled block inside a card. Not a ListRow: a disabled row would swallow taps on the chips inside it on web. */
function Section({ title, last, children }: { title: string; last?: boolean; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.section, !last && { borderBottomColor: t.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text style={{ color: t.text, fontSize: 16 }}>{title}</Text>
      {children}
    </View>
  );
}

function Chip({ label, on, onPress, swatch }: { label: string; on: boolean; onPress(): void; swatch?: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.chip, { borderColor: t.border }, on && { backgroundColor: t.text, borderColor: t.text }]}
    >
      {swatch && <View style={[styles.swatch, { backgroundColor: swatch }]} />}
      <Text style={{ color: on ? t.background : t.text, fontSize: 13 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  arrow: { fontSize: 22, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '100%' },
  swatch: { width: 8, height: 8 },
  outline: { borderWidth: 1.5, borderRadius: 4, paddingVertical: 12, alignItems: 'center' },
});
