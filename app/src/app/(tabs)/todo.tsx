// To-do: a plain checklist the student keeps on the phone. Type to add, tap the box to check off,
// tap the item to set a due date, link a class, add notes or delete it.
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { useTodos } from '@/storage/todos';
import { dayKey, dueLabel, groupTodos, openCount, type Todo } from '@/core/todos';
import { useDisplayClasses, type DisplayClass } from '@/components/grades/colors';
import { Card, Empty, READABLE, SectionLabel } from '@/components/ui';
import { Checkbox } from '@/components/todo/Checkbox';

export default function TodoScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const todos = useTodos((s) => s.todos);
  const classes = useDisplayClasses(true);
  // The field is uncontrolled and is cleared just after the submit event, not inside it: on iOS with a
  // hardware keyboard, a value prop or a clear() during the submit let the old text join the next item,
  // and rebuilding the field lost whatever was typed while it was swapped.
  const draft = useRef('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [hasText, setHasText] = useState(false);
  // Grouped against today's date each time the tab draws (cheap: a sort of a short list).
  const today = new Date();
  const groups = groupTodos(todos, today);
  const open = openCount(todos);

  const onChange = (text: string) => {
    draft.current = text;
    setHasText(!!text.trim());
  };
  // Return can fire before the last keystroke reaches onChange, so the submit passes the field's own text.
  const last = useRef<{ title: string; at: number } | null>(null);
  const add = (raw = draft.current) => {
    // Keys typed on a hardware keyboard in the instant before the clear can land after the old text, so a
    // quick next submit arrives as "old titlenew title". Within a couple of seconds of an add, drop that prefix.
    const prev = last.current;
    const text = prev && Date.now() - prev.at < 2500 && raw.startsWith(prev.title) && raw.length > prev.title.length ? raw.slice(prev.title.length) : raw;
    const saved = useTodos.getState().add({ title: text });
    if (saved) {
      last.current = { title: raw, at: Date.now() };
      onChange('');
      setTimeout(() => {
        input.current?.clear();
        onChange('');
      }, 0);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={[READABLE, { paddingBottom: 24 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.header}>
          <Text narrow style={[styles.title, { color: t.text }]}>TO-DO</Text>
          {open > 0 && <Text narrow style={[styles.count, { color: t.muted }]}>{`${open} OPEN`}</Text>}
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => router.push('/todo-edit')} hitSlop={12} accessibilityRole="button" accessibilityLabel="New to-do with a due date or class">
            <Text narrow style={[styles.word, { color: t.text }]}>NEW</Text>
          </Pressable>
        </View>

        <View style={[styles.addRow, { borderColor: t.text }]}>
          <TextInput
            ref={input}
            onChangeText={onChange}
            placeholder="Add a to-do"
            placeholderTextColor={t.muted}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={(e) => add(e.nativeEvent.text)}
            style={[styles.addInput, { color: t.text }]}
            accessibilityLabel="New to-do"
          />
          <Pressable onPress={() => add()} disabled={!hasText} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add to-do">
            <Text narrow style={[styles.word, { color: hasText ? t.text : t.muted }]}>ADD</Text>
          </Pressable>
        </View>

        {groups.length === 0 && <Empty title="Nothing to do" text="Type above to add homework, a reminder, anything. Tap an item later to give it a due date or a class." />}

        {groups.map((g) => (
          <View key={g.id}>
            <SectionLabel
              right={
                g.id === 'done' ? (
                  <Pressable onPress={() => useTodos.getState().clearDone()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear done items">
                    <Text narrow style={[styles.clear, { color: t.muted }]}>CLEAR</Text>
                  </Pressable>
                ) : undefined
              }
            >
              <Text style={g.id === 'overdue' ? { color: t.bad } : undefined}>{g.title}</Text>
            </SectionLabel>
            <Card>
              {g.items.map((item, i) => (
                <TodoRow key={item.id} item={item} today={today} showDue={g.id !== 'today' && g.id !== 'tomorrow'} cls={classes.find((c) => c.id === item.classId)} last={i === g.items.length - 1} />
              ))}
            </Card>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function TodoRow({ item, today, cls, last, showDue }: { item: Todo; today: Date; cls?: DisplayClass; last: boolean; showDue: boolean }) {
  const t = useTheme();
  // Under "Today" and "Tomorrow" the section title already says when it's due.
  const due = item.due && showDue ? dueLabel(item.due, today) : null;
  const late = !item.done && !!item.due && item.due < dayKey(today);
  const meta = [cls?.title, due].filter(Boolean);
  return (
    <View style={[styles.row, !last && { borderBottomColor: t.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Checkbox checked={item.done} onPress={() => useTodos.getState().toggle(item.id)} label={item.title} />
      <Pressable
        onPress={() => router.push({ pathname: '/todo-edit', params: { id: item.id } })}
        accessibilityRole="button"
        accessibilityHint="Opens details"
        style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}
      >
        <Text style={[styles.rowTitle, { color: item.done ? t.muted : t.text }, item.done && styles.struck]}>{item.title}</Text>
        {meta.length > 0 && (
          <View style={styles.metaRow}>
            {cls && <View style={[styles.swatch, { backgroundColor: cls.swatch }]} />}
            <Text style={[styles.meta, { color: t.muted }]} numberOfLines={1}>
              {cls?.title}
              {cls && due ? '  ·  ' : ''}
              {due ? <Text style={late ? { color: t.bad, fontWeight: '700' } : undefined}>{due}</Text> : null}
            </Text>
          </View>
        )}
        {!!item.notes && (
          <Text style={[styles.meta, { color: t.muted }]} numberOfLines={1}>
            {item.notes}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
  title: { fontSize: 30, fontWeight: '800' },
  count: { fontSize: 15, fontWeight: '700', letterSpacing: 0.8 },
  word: { fontSize: 14, fontWeight: '700', letterSpacing: 1 },
  clear: { fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginBottom: 16, paddingHorizontal: 12, borderWidth: 1.5, borderRadius: 2, minHeight: 48 },
  addInput: { flex: 1, fontSize: 17, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  rowMain: { flex: 1, minWidth: 0, gap: 3, minHeight: 24, justifyContent: 'center' },
  rowTitle: { fontSize: 16, lineHeight: 22 },
  struck: { textDecorationLine: 'line-through' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 8, height: 8 },
  meta: { fontSize: 13, flexShrink: 1 },
});
