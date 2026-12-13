// Class screen: header in the class colour, then Date / Category / Chart views.
// The calculator button turns on what-if mode: drag or type scores, drop assignments, add mock ones.
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { applyChanges, classGrade, letterFor, whatIf } from '@/core/grades';
import type { Assignment } from '@/core/types';
import { useGrades } from '@/state/grades';
import { MOCK_PREFIX, useWhatIf } from '@/state/whatif';
import { useSettings } from '@/storage/settings';
import { formatPercent, useDisplayClass } from '@/components/grades/colors';
import { Segmented, READABLE } from '@/components/ui';
import { useTheme } from '@/theme';
import { ClassInkContext, type ClassInk } from '@/components/class/ink';
import { AssignmentRow } from '@/components/class/AssignmentRow';
import { GradeChart } from '@/components/class/GradeChart';
import { groupByWeek, parseDay, shortDateYear } from '@/components/class/weeks';
import { mailto, newAssignmentIds, scoreMap, teacherEmail, timeAgo } from '@/features/changes';

type View_ = 'date' | 'category' | 'chart';
const EMPTY: never[] = [];

export default function ClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const cls = useDisplayClass(id);
  const t = useTheme();
  const assignments = useGrades((s) => s.assignments[id] ?? EMPTY) as Assignment[];
  const storedCategories = useGrades((s) => s.categories[id]);
  const categories = storedCategories ?? cls?.categories ?? EMPTY;
  const decimals = useSettings((s) => s.decimals);
  const termStart = useSettings((s) => s.firstDayOfSchool);
  const changes = useWhatIf((s) => s.changes[id] ?? EMPTY);
  const { upsert, drop, reset } = useWhatIf.getState();

  const [view, setView] = useState<View_>('date');
  const [calc, setCalc] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // New or rescored since the last visit; frozen for this visit so the dots stay while you look.
  const [newIds] = useState(() => newAssignmentIds(assignments, useSettings.getState().seenAssignments[id]));
  const fetchedAt = useGrades((s) => s.fetchedAt);

  // Opening a class clears its "updated" dot on the dashboard and its "new" markers next time.
  useEffect(() => {
    if (cls?.percent != null) useSettings.getState().markSeen(id, cls.percent);
    if (assignments.length) useSettings.getState().markAssignmentsSeen(id, scoreMap(assignments));
  }, [id, cls?.percent, assignments]);

  const real = useMemo(() => classGrade(assignments, categories), [assignments, categories]);
  const hypo = useMemo(() => whatIf(assignments, categories, changes), [assignments, categories, changes]);
  // In calculator mode, dropped assignments stay visible (struck through) so they can be put back.
  const shown = useMemo(() => {
    if (!calc) return assignments;
    const edits = changes.filter((c) => !c.remove);
    return applyChanges(assignments, edits);
  }, [calc, assignments, changes]);
  const byId = useMemo(() => new Map(changes.map((c) => [c.id, c])), [changes]);

  if (!cls) {
    return (
      <View style={[styles.screen, { backgroundColor: '#3F3F46', paddingTop: insets.top + 40 }]}>
        <Text style={styles.name}>Class not found</Text>
      </View>
    );
  }

  // Header in the class colour, assignments on the app's paper background.
  const ink: ClassInk = { fg: t.text, sub: t.muted, line: t.border, soft: t.elevated, mark: cls.color, onMark: '#FFFFFF' };
  // Header text follows the colour: white on deep colours, near-black on pastels and neon.
  const lightInk = cls.ink === '#FFFFFF';
  const hi = { color: cls.ink };
  const body = { text: { color: t.text }, muted: { color: t.muted }, line: { borderBottomColor: t.border } };

  const realPct = real.percent ?? cls.percent ?? null;
  const headerPct = calc ? hypo : cls.percent ?? real.percent;
  const headerLetter = calc ? letterFor(hypo) : cls.letter ?? letterFor(real.percent);

  const row = (a: Assignment, subtitle: string) => {
    const change = byId.get(a.id);
    return (
      <AssignmentRow
        key={a.id}
        a={a}
        subtitle={subtitle}
        calc={calc}
        selected={selected === a.id}
        edited={!!change && !change.remove}
        dropped={!!change?.remove}
        mock={a.id.startsWith(MOCK_PREFIX)}
        isNew={newIds.has(a.id)}
        onPress={() =>
          calc ? setSelected(selected === a.id ? null : a.id) : router.push({ pathname: '/assignment', params: { classId: id, id: a.id } })
        }
        onScore={(points, maxPoints) => upsert(id, { id: a.id, points, maxPoints, missing: false, excused: false })}
        onDrop={() => {
          if (a.id.startsWith(MOCK_PREFIX)) drop(id, a.id);
          else if (change?.remove) drop(id, a.id);
          else upsert(id, { id: a.id, remove: true });
        }}
        onReset={() => drop(id, a.id)}
      />
    );
  };

  // Drops the lowest-scoring graded assignment in a category that isn't dropped yet.
  const dropLowest = (category: string) => {
    const dropped = new Set(changes.filter((c) => c.remove).map((c) => c.id));
    const lowest = applyChanges(assignments, changes.filter((c) => !c.remove))
      .filter((a) => a.category === category && a.points != null && a.maxPoints && !dropped.has(a.id))
      .sort((a, b) => a.points! / a.maxPoints! - b.points! / b.maxPoints!)[0];
    if (lowest) upsert(id, { id: lowest.id, remove: true });
  };

  const subtitleDate = (a: Assignment) => (a.dueDate ? shortDateYear(parseDay(a.dueDate)) : 'No due date');

  return (
    <View style={[styles.screen, { backgroundColor: cls.swatch }]}>
      <View style={{ paddingTop: insets.top + 6 }}>
        <View style={styles.topRow}>
          {calc ? (
            <Pressable hitSlop={10} onPress={() => { setCalc(false); setSelected(null); }}>
              <Text narrow style={[styles.act, hi]}>DONE</Text>
            </Pressable>
          ) : (
            <Pressable hitSlop={14} onPress={() => router.back()} accessibilityLabel="Close">
              <Text narrow style={[styles.act, hi]}>CLOSE</Text>
            </Pressable>
          )}
          <View style={styles.topActions}>
            {!calc && (
              <Pressable hitSlop={8} onPress={() => setCalc(true)} accessibilityLabel="What-if calculator">
                <Text narrow style={[styles.act, hi]}>WHAT-IF</Text>
              </Pressable>
            )}
            <Pressable hitSlop={8} accessibilityLabel="Edit name and colour" onPress={() => router.push({ pathname: '/class-style', params: { id } })}>
              <Text narrow style={[styles.act, hi]}>EDIT</Text>
            </Pressable>
            <Pressable
              hitSlop={8}
              accessibilityLabel="Email teacher"
              onPress={() => Linking.openURL(mailto(teacherEmail(cls), cls.name, cls.teacher ? `Hi ${cls.teacher},\n\n` : ''))}
            >
              <Text narrow style={[styles.act, hi]}>EMAIL</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text narrow style={[styles.name, hi]} numberOfLines={2}>
              {cls.title.toUpperCase()}
            </Text>
            <Text style={[styles.meta, hi, { opacity: 0.85 }]} numberOfLines={1}>
              {[cls.teacher, cls.period && `Period ${cls.period}`, cls.room && `Room ${cls.room}`, fetchedAt && `updated ${timeAgo(fetchedAt)}`]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.big, hi]}>{formatPercent(headerPct, decimals)}</Text>
            <Text style={[styles.big, hi]}>{headerLetter ?? ''}</Text>
          </View>
        </View>

        <Segmented
          style={{ marginHorizontal: 16, marginBottom: 10 }}
          value={view}
          onChange={(v) => setView(v as View_)}
          tint={lightInk ? { bg: 'rgba(0,0,0,0.15)', active: '#FFFFFF', text: 'rgba(255,255,255,0.9)', activeText: '#18181B' } : { bg: 'rgba(0,0,0,0.08)', active: '#18181B', text: 'rgba(24,24,27,0.8)', activeText: '#FFFFFF' }}
          options={[
            { value: 'date', label: 'Date' },
            { value: 'category', label: 'Category' },
            { value: 'chart', label: 'Chart' },
          ]}
        />
      </View>

      <ClassInkContext.Provider value={ink}>
      <ScrollView style={[styles.body, { backgroundColor: t.background }]} contentContainerStyle={[READABLE, { paddingBottom: insets.bottom + (calc ? 90 : 24) }]}>
        {calc && view !== 'chart' && (
          <Pressable style={[styles.addMock, body.line]} onPress={() => router.push({ pathname: '/what-if/[id]', params: { id } })}>
            <Text style={[styles.addMockText, { color: t.accent }]}>Add mock assignment…</Text>
          </Pressable>
        )}

        {assignments.length === 0 && (
          <Text style={[styles.note, body.muted]}>
            No assignments yet. They show up after the next refresh once the portal has them.
          </Text>
        )}

        {view === 'date' &&
          groupByWeek(shown, termStart).map((g) => (
            <View key={g.key}>
              <Text narrow style={[styles.week, body.text, { backgroundColor: t.elevated }]}>{g.title.toUpperCase()}</Text>
              {g.items.map((a) => row(a, a.category || 'No category'))}
            </View>
          ))}

        {view === 'category' &&
          (calc ? classGrade(applyChanges(assignments, changes), categories) : real).categories.map((c) => {
            const isOpen = open[c.name];
            const items = shown.filter((a) => a.category === c.name).sort((a, b) => (b.dueDate ?? '').localeCompare(a.dueDate ?? ''));
            const lost = c.possible - c.earned;
            // grade percentage points this category costs you right now
            const cost = c.percent != null ? ((100 - Math.min(100, c.percent)) * c.effectiveWeight) / 100 : 0;
            return (
              <View key={c.name}>
                <Pressable style={[styles.catRow, body.line]} onPress={() => setOpen({ ...open, [c.name]: !isOpen })}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.catName, body.text]}>{c.name}</Text>
                    <Text style={[styles.meta, body.muted]}>
                      {[
                        c.weight != null ? `${c.weight}% of grade` : `${Math.round(c.effectiveWeight)}% of points`,
                        `${c.assignmentCount} graded`,
                        lost > 0 ? `−${+lost.toFixed(2)} pts` : null,
                        cost >= 0.05 ? `costs ${cost.toFixed(1)}%` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  {calc && c.assignmentCount > 1 && (
                    <Pressable onPress={() => dropLowest(c.name)} style={[styles.dropBtn, { borderColor: t.border }]} hitSlop={6}>
                      <Text style={[styles.dropText, body.text]}>Drop lowest</Text>
                    </Pressable>
                  )}
                  <Text style={[styles.catPct, body.text]}>{formatPercent(c.percent, decimals)}</Text>
                  <Text style={[styles.catChevron, body.muted]}>{isOpen ? '⌄' : '›'}</Text>
                </Pressable>
                {isOpen && items.map((a) => row(a, subtitleDate(a)))}
              </View>
            );
          })}

        {view === 'chart' && <GradeChart classId={id} assignments={calc ? applyChanges(assignments, changes) : assignments} categories={categories} />}

        {!calc && assignments.length > 0 && (
          <Pressable style={[styles.needRow, { backgroundColor: t.dark ? t.elevated : '#111111' }]} onPress={() => router.push({ pathname: '/what-if/[id]', params: { id } })}>
            <Text style={[styles.catName, { color: '#FFFFFF' }]}>What do I need on the final?</Text>
            <Text style={[styles.catChevron, { color: '#FFD100', width: 'auto', fontSize: 13, fontWeight: '800' }]}>WHAT-IF →</Text>
          </Pressable>
        )}
      </ScrollView>
      </ClassInkContext.Provider>

      {calc && (
        <View style={[styles.calcBar, { paddingBottom: insets.bottom + 12, backgroundColor: cls.swatch }]}>
          <Text style={[styles.calcText, hi]}>
            {formatPercent(realPct, Math.max(1, decimals))}  →  {formatPercent(hypo, Math.max(1, decimals))}
          </Text>
          {changes.length > 0 && (
            <Pressable onPress={() => { reset(id); setSelected(null); }} hitSlop={8}>
              <Text style={[styles.resetText, hi]}>Reset</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, height: 36 },
  topActions: { flexDirection: 'row', gap: 18, alignItems: 'center' },
  act: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', letterSpacing: 1 },
  topIcon: { color: '#FFFFFF', fontSize: 24, fontWeight: '700', width: 44 },
  topText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', width: 44 },
  close: { color: '#FFFFFF', fontSize: 30, lineHeight: 30, marginTop: -10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10 },
  name: { color: '#FFFFFF', fontSize: 30, lineHeight: 32, fontWeight: '700' },
  meta: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2 },
  big: { color: '#FFFFFF', fontSize: 30, lineHeight: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
  body: { flex: 1 },
  addMock: { alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.5)' },
  addMockText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  week: { fontWeight: '700', fontSize: 13, letterSpacing: 1.2, paddingHorizontal: 18, paddingVertical: 8 },
  catRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.5)' },
  catName: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  catPct: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  catChevron: { color: '#FFFFFF', fontSize: 20, width: 22, textAlign: 'right' },
  note: { color: '#FFFFFF', padding: 24, textAlign: 'center', opacity: 0.9 },
  calcBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.6)' },
  dropBtn: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)', borderRadius: 2, paddingHorizontal: 8, paddingVertical: 3, marginRight: 10 },
  dropText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  needRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 16, marginTop: 20, marginHorizontal: 18 },
  calcText: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  resetText: { color: '#FFFFFF', fontSize: 14, textDecorationLine: 'underline' },
});
