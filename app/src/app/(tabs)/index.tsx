// Grades dashboard: one full-width row per class in its colour, GPA pill on top.
// "Customize appearance" (from Settings) turns on an edit panel for colours, names and decimals.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coursesFromClasses, gpa, gradePoints } from '@/core/grades';
import { useGrades } from '@/state/grades';
import { useUi } from '@/state/ui';
import { useSettings } from '@/storage/settings';
import { useTheme } from '@/theme';
import { SWATCHES, formatPercent, useDisplayClasses, type DisplayClass } from '@/components/grades/colors';
import { Button, Segmented, Stepper } from '@/components/ui';
import { loadDemoData } from '@/mock/demo';
import { refresh } from '@/sync/refresh';
import { timeAgo, useMissing, useNewCounts } from '@/features/changes';
import { buildScale } from '@/features/gpa';

type Tab = 'colors' | 'names' | 'order' | 'decimals';

export default function GradesScreen() {
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const all = useDisplayClasses(true);
  const terms = useGrades((s) => s.classes).map((c) => c.termId);
  const termIds = [...new Set(terms)];
  const termNames = useGrades((s) => s.terms);
  const status = useGrades((s) => s.status);
  const hydrated = useGrades((s) => s.hydrated);
  const { customizing, setCustomizing, termId, setTermId } = useUi();
  const decimals = useSettings((s) => s.decimals);
  const display = useSettings((s) => s.gradeDisplay);
  const seen = useSettings((s) => s.seen);
  const gpaSettings = useSettings((s) => s.gpa);
  const fetchedAt = useGrades((s) => s.fetchedAt);
  const newCounts = useNewCounts();
  const missing = useMissing();
  const scale = useMemo(() => buildScale(gpaSettings), [gpaSettings]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('colors');

  const term = termId && termIds.includes(termId) ? termId : termIds[termIds.length - 1];
  const inTerm = all.filter((c) => !term || c.termId === term);
  const visible = customizing ? inTerm : inTerm.filter((c) => !c.prefs.hidden);

  // Term GPA from the letters on the dashboard, using the GPA screen's settings.
  const termGpa = useMemo(() => {
    const courses = coursesFromClasses(visible.filter((c) => gpaSettings.courses[c.id]?.level !== 'exclude'));
    return gpa(courses, gpaSettings.mode);
  }, [visible, gpaSettings]);

  useEffect(() => {
    if (!customizing) setSelected(null);
  }, [customizing]);

  // First time we see a class, remember its grade so later changes get the "updated" dot.
  useEffect(() => {
    const { seen: s, markSeen } = useSettings.getState();
    for (const c of all) if (s[c.id] == null) markSeen(c.id, c.percent);
  }, [all]);

  // Nobody signed in and nothing saved: start the setup flow (pick school, sign in).
  if (all.length === 0 && hydrated && status !== 'syncing') return <Redirect href="/connect" />;
  if (all.length === 0) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top, backgroundColor: t.background }]}>
        <Text style={[styles.emptyTitle, { color: t.text }]}>No grades yet</Text>
        <Text style={[styles.emptyText, { color: t.muted }]}>Sign in to your school portal to see your classes.</Text>
        <Button title="Sign in" onPress={() => router.push('/sign-in')} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        <Button title="Try it with demo data" kind="plain" onPress={loadDemoData} />
        <Pressable onPress={() => router.push('/settings')} hitSlop={10}>
          <Text style={{ color: t.muted, marginTop: 12 }}>Settings</Text>
        </Pressable>
      </View>
    );
  }

  const barColor = visible[0]?.color ?? t.accent;
  const isDemo = all.every((c) => c.id.startsWith('demo-'));
  const sel = visible.find((c) => c.id === selected);

  return (
    <View style={[styles.screen, { backgroundColor: t.background }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8, backgroundColor: barColor }]}>
        <Pressable onPress={() => router.push('/settings')} hitSlop={12} accessibilityLabel="Settings">
          <Text style={styles.icon}>⚙︎</Text>
        </Pressable>
        <Pressable style={styles.gpaPill} onPress={() => router.push('/gpa')}>
          <Text style={styles.gpaText}>Term GPA: {termGpa == null ? '—' : termGpa.toFixed(2)}  ›</Text>
        </Pressable>
        <Pressable onPress={() => refresh('pull')} hitSlop={12} accessibilityLabel="Refresh grades">
          <Text style={styles.icon}>{status === 'syncing' ? '…' : '↻'}</Text>
        </Pressable>
      </View>

      {isDemo ? (
        !customizing && <Pressable onPress={() => router.push({ pathname: '/connect', params: { mode: 'add' } })} style={[styles.banner, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={{ color: t.text, fontSize: 14 }}>These are made-up demo classes. Tap to connect your school.</Text>
        </Pressable>
      ) : (status === 'needs-sign-in' || status === 'signed-out' || status === 'offline' || status === 'error') && (
        <Pressable
          onPress={() => (status === 'offline' || status === 'error' ? refresh('pull') : router.push('/sign-in'))}
          style={[styles.banner, { backgroundColor: t.card, borderColor: t.border }]}
        >
          <Text style={{ color: t.text, fontSize: 14 }}>
            {status === 'offline'
              ? 'Offline. Showing saved grades. Tap to try again.'
              : status === 'error'
                ? "Couldn't refresh. Tap to try again."
                : status === 'signed-out'
                  ? 'Not signed in. Tap to sign in to your school portal.'
                  : 'Sign in again to keep your grades up to date.'}
          </Text>
        </Pressable>
      )}

      {!customizing && (
        <View style={[styles.strip, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={{ color: t.muted, fontSize: 13 }}>Updated {timeAgo(fetchedAt)}</Text>
          {missing.length > 0 && (
            <Pressable onPress={() => router.push('/missing')} style={[styles.missingPill, { backgroundColor: t.bad }]}>
              <Text style={styles.missingText}>{missing.length} missing  ›</Text>
            </Pressable>
          )}
        </View>
      )}

      {termIds.length > 1 && !customizing && (
        <Segmented
          style={{ margin: 8 }}
          value={term ?? ''}
          onChange={(v) => setTermId(v)}
          options={termIds.map((id) => ({ value: id, label: termNames.find((x) => x.id === id)?.name ?? id }))}
        />
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={status === 'syncing'} onRefresh={() => void refresh('pull')} />}
      >
        {visible.map((c) => (
          <ClassRow
            key={c.id}
            c={c}
            decimals={decimals}
            display={display}
            updated={(c.percent != null && seen[c.id] != null && seen[c.id] !== c.percent) || (newCounts[c.id] ?? 0) > 0}
            newCount={newCounts[c.id] ?? 0}
            gradePts={gradePoints(c.letter, scale)}
            dimmed={customizing && !!selected && selected !== c.id}
            onPress={() => {
              if (customizing) setSelected(c.id === selected ? null : c.id);
              else router.push({ pathname: '/class/[id]', params: { id: c.id } });
            }}
          />
        ))}
      </ScrollView>

      {customizing && (
        <CustomizePanel tab={tab} setTab={setTab} selected={sel} classes={visible} onDone={() => setCustomizing(false)} />
      )}
    </View>
  );
}

function ClassRow({
  c,
  decimals,
  display,
  updated,
  newCount,
  gradePts,
  dimmed,
  onPress,
}: {
  c: DisplayClass;
  decimals: number;
  display: string;
  updated: boolean;
  newCount: number;
  gradePts: number | null;
  dimmed: boolean;
  onPress(): void;
}) {
  const arrow = c.trend === 'up' ? '▲' : c.trend === 'down' ? '▼' : '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[c.title, formatPercent(c.percent, decimals), c.letter, updated && 'updated', newCount > 0 && `${newCount} new`, (c.missingCount ?? 0) > 0 && `${c.missingCount} missing`].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, { backgroundColor: c.color, opacity: dimmed ? 0.45 : pressed ? 0.85 : 1 }]}>
      <View style={{ flex: 1, marginRight: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {updated && <View style={styles.dot} />}
          <Text style={styles.name} numberOfLines={1}>
            {c.title.toUpperCase()}
          </Text>
        </View>
        {(newCount > 0 || (c.missingCount ?? 0) > 0) && (
          <Text style={styles.sub}>
            {[newCount > 0 && `${newCount} new`, (c.missingCount ?? 0) > 0 && `${c.missingCount} missing`].filter(Boolean).join(' · ')}
          </Text>
        )}
        {c.prefs.hidden && <Text style={styles.sub}>Hidden</Text>}
      </View>
      <View style={styles.grade}>
        {display === 'points' && <Text style={styles.percent}>{gradePts == null ? '—' : gradePts.toFixed(1)}</Text>}
        {(display === 'both' || display === 'percent') && (
          <Text style={styles.percent}>
            {arrow ? <Text style={styles.arrow}>{arrow} </Text> : null}
            {formatPercent(c.percent, decimals)}
          </Text>
        )}
        {display !== 'percent' && <Text style={display === 'points' ? styles.sub : styles.letter}>{c.letter ?? ''}</Text>}
      </View>
    </Pressable>
  );
}

function CustomizePanel({ tab, setTab, selected, classes, onDone }: { tab: Tab; setTab(t: Tab): void; selected?: DisplayClass; classes: DisplayClass[]; onDone(): void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { setClassPrefs, update } = useSettings.getState();
  const decimals = useSettings((s) => s.decimals);

  const move = (dir: -1 | 1) => {
    if (!selected) return;
    const order = classes.map((c) => c.id);
    const i = order.indexOf(selected.id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    order.forEach((id, k) => setClassPrefs(id, { order: k }));
  };

  return (
    <View style={[styles.panel, { backgroundColor: t.card, paddingBottom: insets.bottom + 12 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Segmented
          style={{ flex: 1 }}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'colors', label: 'Colors' },
            { value: 'names', label: 'Names' },
            { value: 'order', label: 'Order' },
            { value: 'decimals', label: 'Decimals' },
          ]}
        />
        <Pressable onPress={onDone} style={[styles.done, { backgroundColor: t.accent }]}>
          <Text style={{ color: t.onAccent, fontWeight: '700' }}>Done</Text>
        </Pressable>
      </View>

      {tab === 'decimals' ? (
        <View style={styles.panelBody}>
          <Stepper value={decimals} min={0} max={2} onChange={(v) => update({ decimals: v as 0 | 1 | 2 })} />
          <Text style={{ color: t.muted }}>decimal places</Text>
        </View>
      ) : !selected ? (
        <View style={styles.panelBody}>
          <Text style={{ color: t.muted }}>Tap a class to change its {tab === 'colors' ? 'colour' : tab === 'names' ? 'name' : 'place in the list'}</Text>
        </View>
      ) : tab === 'colors' ? (
        <View style={styles.swatches}>
          {SWATCHES.map((hex) => (
            <Pressable
              key={hex}
              onPress={() => setClassPrefs(selected.id, { color: hex })}
              style={[styles.swatch, { backgroundColor: hex }, selected.color === hex && { borderColor: t.text, borderWidth: 3 }]}
            />
          ))}
          <Pressable onPress={() => setClassPrefs(selected.id, { color: undefined })} style={[styles.swatch, styles.swatchReset, { borderColor: t.border }]}>
            <Text style={{ color: t.muted, fontSize: 11 }}>Auto</Text>
          </Pressable>
        </View>
      ) : tab === 'names' ? (
        <View style={{ gap: 10, paddingTop: 14 }}>
          <TextInput
            value={selected.prefs.nickname ?? ''}
            onChangeText={(v) => setClassPrefs(selected.id, { nickname: v || undefined })}
            placeholder={selected.name}
            placeholderTextColor={t.muted}
            style={[styles.input, { color: t.text, borderColor: t.border }]}
          />
          <Pressable onPress={() => setClassPrefs(selected.id, { hidden: !selected.prefs.hidden })}>
            <Text style={{ color: t.accent, fontWeight: '600' }}>{selected.prefs.hidden ? 'Show this class' : 'Hide this class'}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.panelBody, { flexDirection: 'row', gap: 16 }]}>
          <Button title="Move up" kind="plain" onPress={() => move(-1)} />
          <Button title="Move down" kind="plain" onPress={() => move(1)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  icon: { color: 'white', fontSize: 22, width: 28, textAlign: 'center' },
  gpaPill: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 5 },
  gpaText: { color: 'white', fontWeight: '600', fontSize: 15 },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
  name: { flexShrink: 1, color: 'white', fontSize: 17, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: 'white' },
  grade: { alignItems: 'flex-end' },
  percent: { color: 'white', fontSize: 17, fontWeight: '700' },
  arrow: { fontSize: 11 },
  letter: { color: 'white', fontSize: 17, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  emptyTitle: { fontSize: 22, fontWeight: '700' },
  emptyText: { fontSize: 15, textAlign: 'center' },
  panel: { paddingHorizontal: 12, paddingTop: 12, minHeight: 230 },
  panelBody: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, gap: 8 },
  done: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 16, justifyContent: 'center' },
  swatch: { width: 38, height: 38, borderRadius: 19 },
  swatchReset: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 34 },
  missingPill: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  missingText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  banner: { padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
});
