// New personal event for the planner. Saved on the phone only.
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings, type Repeat } from '@/storage/settings';
import { useTheme } from '@/theme';
import { addDays } from '@/features/planner';
import { parseDay } from '@/components/class/weeks';
import { Card, Field, ListRow, SheetHeader, TextButton, ToggleRow, READABLE } from '@/components/ui';

const REPEATS: { value: Repeat; label: string }[] = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const validTime = (s: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);

export default function NewEventScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [day, setDay] = useState(date ? parseDay(date) : addDays(new Date(), 0));
  const [start, setStart] = useState('13:00');
  const [end, setEnd] = useState('14:00');
  const [repeat, setRepeat] = useState<Repeat>('none');

  const at = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(day);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const ok = title.trim() && (allDay || (validTime(start) && validTime(end)));

  const save = () => {
    if (!ok) return;
    useSettings.getState().addEvent({
      id: `ev-${Date.now()}`,
      title: title.trim(),
      allDay,
      start: allDay ? at('00:00') : at(start),
      end: allDay ? at('23:59') : at(end),
      repeat,
    });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ paddingTop: Platform.OS === 'android' ? insets.top : 0 }}>
        <SheetHeader left={<TextButton title="Cancel" onPress={() => router.back()} />} title="New event" right={<TextButton title="Add" bold onPress={save} color={ok ? undefined : t.muted} />} />
      </View>
      <ScrollView contentContainerStyle={[READABLE, { paddingTop: 8 }]} keyboardShouldPersistTaps="handled">
        <Card>
          <Field label="Title" value={title} onChangeText={setTitle} placeholder="Study group, practice…" autoFocus returnKeyType="done" onSubmitEditing={save} />
          <ToggleRow title="All day" value={allDay} onChange={setAllDay} />
          <ListRow
            title="Date"
            right={
              <View style={styles.dateRow}>
                <Pressable onPress={() => setDay(addDays(day, -1))} hitSlop={8}>
                  <Text style={[styles.arrow, { color: t.accent }]}>‹</Text>
                </Pressable>
                <Text style={{ color: t.text, fontSize: 15 }}>{day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                <Pressable onPress={() => setDay(addDays(day, 1))} hitSlop={8}>
                  <Text style={[styles.arrow, { color: t.accent }]}>›</Text>
                </Pressable>
              </View>
            }
          />
          {!allDay && (
            <>
              <ListRow title="Starts" right={<TimeInput value={start} onChange={setStart} />} />
              <ListRow title="Ends" right={<TimeInput value={end} onChange={setEnd} />} />
            </>
          )}
          <ListRow
            last
            title="Repeats"
            subtitle={
              <View style={styles.chips}>
                {REPEATS.map((r) => (
                  <Pressable key={r.value} onPress={() => setRepeat(r.value)} style={[styles.chip, { borderColor: t.border }, repeat === r.value && { backgroundColor: t.accent, borderColor: t.accent }]}>
                    <Text style={{ color: repeat === r.value ? t.onAccent : t.text, fontSize: 13 }}>{r.label}</Text>
                  </Pressable>
                ))}
              </View>
            }
          />
        </Card>
      </ScrollView>
    </View>
  );
}

function TimeInput({ value, onChange }: { value: string; onChange(v: string): void }) {
  const t = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder="HH:MM"
      keyboardType="numbers-and-punctuation"
      style={[styles.time, { color: validTime(value) ? t.text : t.bad, backgroundColor: t.elevated }]}
    />
  );
}

const styles = StyleSheet.create({
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  arrow: { fontSize: 22, fontWeight: '600' },
  // Fixed width: a TextInput with no width can claim the whole row on some platforms and squeeze the label.
  time: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, fontSize: 15, width: 84, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
});
