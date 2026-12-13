// Planner: a week strip, each day's bell schedule with your classes, your own events,
// and an Upcoming list of assignments that are due soon.
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Assignment } from '@/core/types';
import { useGrades } from '@/state/grades';
import { useSettings } from '@/storage/settings';
import { useTheme } from '@/theme';
import { DEMO_BELL_SCHEDULES } from '@/mock/demo';
import { addDays, dayKey, dayTypeFor, entriesForDay, occursOn, relativeDays, sameDay, schoolDayNumber, timeLabel } from '@/features/planner';
import { useDisplayClasses } from '@/components/grades/colors';
import { parseDay, shortDate } from '@/components/class/weeks';
import { Card, Empty, READABLE, Segmented } from '@/components/ui';
import { isClassCountdownRunning, startClassCountdown, stopClassCountdown } from '@/widgets';

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function PlannerScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useMemo(() => addDays(new Date(), 0), []);
  const [mode, setMode] = useState<'schedule' | 'upcoming'>('schedule');
  const [selected, setSelected] = useState(today);
  const weekStart = addDays(selected, -selected.getDay());

  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}>
      <View style={[READABLE, { flex: 1 }]}>
      <Segmented
        style={{ marginHorizontal: 16, marginTop: 4 }}
        value={mode}
        onChange={(v) => setMode(v as 'schedule' | 'upcoming')}
        options={[
          { value: 'schedule', label: 'Schedule' },
          { value: 'upcoming', label: 'Upcoming' },
        ]}
      />
      {mode === 'schedule' ? (
        <>
          <View style={styles.header}>
            <Text narrow style={[styles.month, { color: t.text }]}>{MONTHS[selected.getMonth()].toUpperCase()}</Text>
            {/* Jump back after paging through weeks. */}
            {!sameDay(selected, today) && (
              <Pressable onPress={() => setSelected(today)} hitSlop={10} accessibilityRole="button" style={[styles.todayBtn, { borderColor: t.border }]}>
                <Text narrow style={{ color: t.text, fontWeight: '700', letterSpacing: 0.8 }}>TODAY</Text>
              </Pressable>
            )}
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => router.push({ pathname: '/event-new', params: { date: dayKey(selected) } })} hitSlop={12} accessibilityLabel="Add event">
              <Text narrow style={[styles.addText, { color: t.text }]}>ADD</Text>
            </Pressable>
          </View>
          <WeekStrip start={weekStart} selected={selected} today={today} onSelect={setSelected} />
          <CountdownButton />
          <DayList from={selected} today={today} />
        </>
      ) : (
        <Upcoming today={today} />
      )}
      </View>
    </View>
  );
}

/** Starts or stops the Lock Screen class countdown (Live Activity / Android live notification). */
function CountdownButton() {
  const t = useTheme();
  const [running, setRunning] = useState(() => isClassCountdownRunning());
  const [note, setNote] = useState('');
  return (
    <Pressable
      onPress={async () => {
        if (running) {
          await stopClassCountdown();
          setRunning(false);
          setNote('');
        } else {
          const ok = await startClassCountdown();
          setRunning(ok);
          setNote(ok ? '' : 'No more classes today, or notifications are off.');
        }
      }}
      style={[styles.countdown, { borderColor: t.text, backgroundColor: t.text }]}
    >
      <Text narrow style={{ color: t.background, fontWeight: '700', fontSize: 15, letterSpacing: 0.8 }}>{running ? 'STOP CLASS COUNTDOWN' : 'START CLASS COUNTDOWN ON LOCK SCREEN'}</Text>
      {note ? <Text style={{ color: t.background, opacity: 0.75, fontSize: 12 }}>{note}</Text> : null}
    </Pressable>
  );
}

function WeekStrip({ start, selected, today, onSelect }: { start: Date; selected: Date; today: Date; onSelect(d: Date): void }) {
  const t = useTheme();
  const overrides = useSettings((s) => s.dayTypes);
  return (
    <View style={styles.strip}>
      <Pressable onPress={() => onSelect(addDays(selected, -7))} hitSlop={8}>
        <Text style={[styles.arrow, { color: t.muted }]}>‹</Text>
      </Pressable>
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
        const on = sameDay(d, selected);
        const type = dayTypeFor(d, overrides);
        return (
          <Pressable key={dayKey(d)} onPress={() => onSelect(d)} style={[styles.day, on && { backgroundColor: t.text }]}>
            <Text maxFontSizeMultiplier={1.2} style={[styles.dow, { color: on ? t.background : t.muted }]}>{DOW[d.getDay()]}</Text>
            <Text maxFontSizeMultiplier={1.2} style={[styles.dateNum, { color: on ? t.background : sameDay(d, today) ? t.accent : t.text }]}>{d.getDate()}</Text>
            <Text maxFontSizeMultiplier={1.2} style={[styles.type, { color: on ? t.background : t.muted }]} numberOfLines={1}>
              {type ? DEMO_BELL_SCHEDULES[type]?.name : '–'}
            </Text>
          </Pressable>
        );
      })}
      <Pressable onPress={() => onSelect(addDays(selected, 7))} hitSlop={8}>
        <Text style={[styles.arrow, { color: t.muted }]}>›</Text>
      </Pressable>
    </View>
  );
}

function DayList({ from, today }: { from: Date; today: Date }) {
  const t = useTheme();
  const classes = useGrades((s) => s.classes);
  const display = useDisplayClasses(true);
  const { dayTypes, events, firstDayOfSchool, schoolDays } = useSettings();
  const [changing, setChanging] = useState<string | null>(null);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
      {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
        const key = dayKey(d);
        const type = dayTypeFor(d, dayTypes);
        const entries = entriesForDay(d, classes, dayTypes);
        const dayEvents = events.filter((e) => occursOn(e, d));
        const n = type ? schoolDayNumber(d, firstDayOfSchool) : null;
        const label = `${sameDay(d, today) ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'long' })}, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
        return (
          <View key={key} style={{ marginBottom: 8 }}>
            <Text narrow style={[styles.dayTitle, { color: t.text }]}>
              {label.toUpperCase()}
              {n != null && n <= schoolDays ? <Text style={{ color: t.muted }}>{`  ·  DAY ${n}/${schoolDays}`}</Text> : null}
            </Text>

            {type !== null || dayTypes[key] ? (
              <Card style={{ marginBottom: 8 }}>
                <View style={styles.typeRow}>
                  <Text style={{ color: t.text, fontSize: 15 }}>
                    <Text style={{ color: t.muted }}>Bell schedule  </Text>
                    {type ? DEMO_BELL_SCHEDULES[type].name : 'No school'}
                  </Text>
                  <Pressable onPress={() => setChanging(changing === key ? null : key)} style={[styles.change, { backgroundColor: t.elevated }]}>
                    <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>Change</Text>
                  </Pressable>
                </View>
                {changing === key && (
                  <View style={styles.choices}>
                    {[...Object.entries(DEMO_BELL_SCHEDULES).map(([id, b]) => [id, b.name] as const), ['none', 'No school'] as const].map(([id, name]) => (
                      <Pressable
                        key={id}
                        onPress={() => {
                          useSettings.getState().update({ dayTypes: { ...dayTypes, [key]: id } });
                          setChanging(null);
                        }}
                        style={[styles.choice, { borderColor: t.border }]}
                      >
                        <Text style={{ color: t.text }}>{name}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </Card>
            ) : null}

            {entries.map((e) => {
              const c = display.find((x) => x.id === e.classId);
              return (
                <Pressable
                  key={e.period}
                  onPress={() => e.classId && router.push({ pathname: '/class/[id]', params: { id: e.classId } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.classRow, { borderTopColor: t.text, opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.periodBadge, { backgroundColor: c?.swatch ?? t.accent }]}>
                    <Text narrow style={{ color: c?.ink ?? t.onAccent, fontSize: 18, fontWeight: '700' }}>{e.period}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text narrow style={[styles.className, { color: t.text }]} numberOfLines={1}>{(c?.title ?? e.name).toUpperCase()}</Text>
                    {!!e.room && <Text style={[styles.classMeta, { color: t.muted }]}>Room {e.room}</Text>}
                  </View>
                  <Text style={[styles.classTime, { color: t.text }]}>{e.start}–{e.end}</Text>
                </Pressable>
              );
            })}

            {dayEvents.map((e) => (
              <Card key={e.id} style={{ marginBottom: 8 }}>
                <Pressable onLongPress={() => useSettings.getState().removeEvent(e.id)} style={{ padding: 12 }}>
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{e.title}</Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>
                    {e.allDay ? 'All day' : `${timeLabel(e.start)}–${timeLabel(e.end)}`}
                    {e.repeat !== 'none' ? ` · repeats ${e.repeat}` : ''} · hold to delete
                  </Text>
                </Pressable>
              </Card>
            ))}

            {!entries.length && !dayEvents.length && (
              <Card style={{ marginBottom: 8 }}>
                <Text style={[styles.none, { color: t.muted }]}>No events</Text>
              </Card>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Upcoming({ today }: { today: Date }) {
  const t = useTheme();
  const assignments = useGrades((s) => s.assignments);
  const classes = useDisplayClasses(true);
  const groups = useMemo(() => {
    const todayKey = dayKey(today);
    const endOfWeek = addDays(today, 6 - today.getDay());
    const endOfNext = addDays(endOfWeek, 7);
    const items = Object.values(assignments)
      .flat()
      .filter((a): a is Assignment & { dueDate: string } => !!a.dueDate && a.dueDate >= todayKey && a.points == null)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const out: { title: string; items: typeof items }[] = [
      { title: 'This week', items: items.filter((a) => parseDay(a.dueDate) <= endOfWeek) },
      { title: 'Next week', items: items.filter((a) => parseDay(a.dueDate) > endOfWeek && parseDay(a.dueDate) <= endOfNext) },
      { title: 'Later', items: items.filter((a) => parseDay(a.dueDate) > endOfNext) },
    ];
    return out.filter((g) => g.items.length);
  }, [assignments, today]);

  return (
    <ScrollView style={{ flex: 1 }}>
      <Text narrow style={[styles.bigTitle, { color: t.text }]}>UPCOMING</Text>
      {groups.length === 0 && <Empty title="Nothing due" text="Assignments with a future due date show up here." />}
      {groups.map((g) => (
        <View key={g.title}>
          <Text narrow style={[styles.groupTitle, { color: t.muted }]}>{g.title.toUpperCase()}</Text>
          <View style={[styles.upList, { borderTopColor: t.text }]}>
            {g.items.map((a, i) => {
              const c = classes.find((x) => x.id === a.classId);
              const due = parseDay(a.dueDate);
              return (
                <Pressable
                  key={a.id}
                  onPress={() => router.push({ pathname: '/class/[id]', params: { id: a.classId } })}
                  style={[styles.upRow, { borderBottomColor: t.text }]}
                >
                  <View style={[styles.upBadge, { backgroundColor: c?.swatch ?? t.text }]}>
                    <Text narrow style={{ color: c?.ink ?? t.background, fontSize: 16, fontWeight: '700' }}>{c?.period ?? '·'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{a.name}</Text>
                    <Text narrow style={{ color: t.muted, fontSize: 13, fontWeight: '600', letterSpacing: 0.5 }}>{(c?.title ?? '').toUpperCase()}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text narrow style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{relativeDays(due, today).toUpperCase()}</Text>
                    <Text style={{ color: t.muted, fontSize: 13 }}>
                      on {due.toLocaleDateString('en-US', { weekday: 'short' })} {shortDate(due)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  addText: { fontSize: 14, fontWeight: '700', letterSpacing: 1 },
  countdown: { marginHorizontal: 16, marginBottom: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingVertical: 8, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8 },
  todayBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingHorizontal: 10, paddingVertical: 3 },
  month: { fontSize: 22, fontWeight: '800' },
  plus: { fontSize: 26, fontWeight: '600' },
  strip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 10 },
  arrow: { fontSize: 24, paddingHorizontal: 4 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 2 },
  dow: { fontSize: 10, fontWeight: '700' },
  dateNum: { fontSize: 20, fontWeight: '700', marginVertical: 2 },
  type: { fontSize: 9 },
  dayTitle: { fontSize: 18, fontWeight: '800', marginHorizontal: 20, marginTop: 14, marginBottom: 8 },
  typeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 },
  change: { borderRadius: 2, paddingHorizontal: 10, paddingVertical: 4 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  choice: { borderWidth: 1, borderRadius: 2, paddingHorizontal: 10, paddingVertical: 5 },
  classRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, minHeight: 56, paddingVertical: 8, borderTopWidth: 1.5 },
  periodBadge: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  className: { fontSize: 19, fontWeight: '700' },
  classMeta: { fontSize: 12, marginTop: 1 },
  classTime: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  none: { textAlign: 'center', padding: 14 },
  bigTitle: { fontSize: 30, fontWeight: '800', marginHorizontal: 20, marginTop: 16, marginBottom: 12 },
  groupTitle: { fontSize: 13, fontWeight: '700', marginHorizontal: 20, marginBottom: 6 },
  upRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  upList: { marginHorizontal: 20, marginBottom: 18, borderTopWidth: 1.5 },
  upBadge: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
});
