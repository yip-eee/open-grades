// Grades dashboard. Four layouts (Settings > Appearance): bold full-width rows, cards, a compact list, or tiles.
// "Customize appearance" (from Settings) turns on an edit panel for colours, names and decimals.
// Long-press any class to edit its nickname and colour.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coursesFromClasses, gpa, gradePoints } from '@/core/grades';
import { useGrades } from '@/state/grades';
import { useUi } from '@/state/ui';
import { useSettings } from '@/storage/settings';
import { useTheme, type Palette } from '@/theme';
import { gradeColor, type DashboardLayout } from '@/theme/palettes';
import { SWATCHES, formatPercent, useDisplayClasses, type DisplayClass } from '@/components/grades/colors';
import { Button, Segmented, Stepper } from '@/components/ui';
import { loadDemoData } from '@/mock/demo';
import { refresh } from '@/sync/refresh';
import { timeAgo, useMissing, useNewCounts } from '@/features/changes';
import { buildScale } from '@/features/gpa';
import { entriesForDay, schoolDayNumber } from '@/features/planner';
import { classWindow, toDayPeriods } from '@/widgets/schedule';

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
  const layout = useSettings((s) => s.layout);
  const firstDay = useSettings((s) => s.firstDayOfSchool);
  const schoolDays = useSettings((s) => s.schoolDays);
  const byGrade = useSettings((s) => s.gradeColors);
  const seen = useSettings((s) => s.seen);
  const gpaSettings = useSettings((s) => s.gpa);
  const fetchedAt = useGrades((s) => s.fetchedAt);
  const newCounts = useNewCounts();
  const missing = useMissing();
  const scale = useMemo(() => buildScale(gpaSettings), [gpaSettings]);
  const [selected, setSelected] = useState<string | null>(null);
  // Only a pull-to-refresh shows the spinner; background syncs must not push the list down mid-tap.
  const [pulling, setPulling] = useState(false);
  useEffect(() => { if (status !== 'syncing') setPulling(false); }, [status]);
  const [tab, setTab] = useState<Tab>('colors');

  const term = termId && termIds.includes(termId) ? termId : termIds[termIds.length - 1];
  const inTerm = all.filter((c) => !term || c.termId === term);
  const visible = customizing ? inTerm : inTerm.filter((c) => !c.prefs.hidden);

  // Term GPA from the letters on the dashboard, using the GPA screen's settings.
  const termGpa = useMemo(() => {
    const courses = coursesFromClasses(visible.filter((c) => gpaSettings.courses[c.id]?.level !== 'exclude'));
    return gpa(courses, gpaSettings.mode);
  }, [visible, gpaSettings]);

  // The other GPA (weighted if the main one is unweighted, and the other way round), for the Timetable hero.
  const otherMode = gpaSettings.mode === 'unweighted' ? 'weighted' : 'unweighted';
  const otherGpa = useMemo(() => {
    const courses = coursesFromClasses(visible.filter((c) => gpaSettings.courses[c.id]?.level !== 'exclude'));
    return gpa(courses, otherMode);
  }, [visible, gpaSettings, otherMode]);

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

  const timetable = layout === 'timetable';
  // Tiles shares the Timetable header (date, big GPA, missing bar).
  const ttHeader = timetable || layout === 'tiles';
  // Bold rows keep the coloured bar; the other layouts use a plain header.
  const bold = layout === 'rows';
  const barColor = bold ? visible[0]?.swatch ?? t.accent : t.background;
  const barInk = bold ? visible[0]?.ink ?? '#FFFFFF' : t.text;
  const isDemo = all.every((c) => c.id.startsWith('demo-'));
  const sel = visible.find((c) => c.id === selected);

  return (
    <View style={[styles.screen, { backgroundColor: t.background }]}>
      {ttHeader ? (
        <View style={[styles.ttTop, { paddingTop: insets.top + 4 }]}>
          <Text narrow style={[styles.ttDate, { color: t.text }]}>{todayLabel(firstDay, schoolDays)}</Text>
          <View style={{ flexDirection: 'row' }}>
            <Pressable onPress={() => refresh('pull')} style={styles.ttIconBtn} accessibilityLabel="Refresh grades">
              <Text narrow style={[styles.act, { color: t.text }]}>{status === 'syncing' ? 'SYNCING' : 'SYNC'}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/settings')} style={styles.ttIconBtn} accessibilityLabel="Settings">
              <Text narrow style={[styles.act, { color: t.text }]}>SETTINGS</Text>
            </Pressable>
          </View>
        </View>
      ) : (
      <View style={[styles.topBar, { paddingTop: insets.top + 8, backgroundColor: barColor }]}>
        <Pressable onPress={() => router.push('/settings')} hitSlop={12} accessibilityLabel="Settings">
          <Text narrow style={[styles.act, { color: barInk }]}>SETTINGS</Text>
        </Pressable>
        <Pressable style={[styles.gpaPill, { borderColor: bold ? barInk : t.accent }]} onPress={() => router.push('/gpa')} accessibilityRole="button">
          <Text style={[styles.gpaText, { color: bold ? barInk : t.text }]}>Term GPA: {termGpa == null ? '—' : termGpa.toFixed(2)}  ›</Text>
        </Pressable>
        <Pressable onPress={() => refresh('pull')} hitSlop={12} accessibilityLabel="Refresh grades">
          <Text narrow style={[styles.act, { color: barInk }]}>{status === 'syncing' ? 'SYNCING' : 'SYNC'}</Text>
        </Pressable>
      </View>
      )}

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

      {!customizing && !ttHeader && (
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
        refreshControl={<RefreshControl refreshing={pulling && status === 'syncing'} onRefresh={() => { setPulling(true); void refresh('pull'); }} />}
      >
        {ttHeader && !customizing && (
          <View style={styles.ttHero}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 18 }}>
              <Pressable onPress={() => router.push('/gpa')} accessibilityRole="button" accessibilityLabel={`Term GPA ${termGpa == null ? 'not available' : termGpa.toFixed(2)}`}>
                <Text style={[styles.ttGpa, { color: t.text }]} adjustsFontSizeToFit numberOfLines={1}>{termGpa == null ? '—' : termGpa.toFixed(2)}</Text>
                <Text style={[styles.ttGpaLabel, { color: t.text }]}>Term GPA ›</Text>
              </Pressable>
              {otherGpa != null && (
                <View style={{ paddingBottom: 24 }}>
                  <Text style={[styles.ttOther, { color: t.text }]}>{otherGpa.toFixed(2)}</Text>
                  <Text style={{ color: t.muted, fontSize: 12 }}>{otherMode}</Text>
                </View>
              )}
            </View>
            {missing.length > 0 && (
              <Pressable onPress={() => router.push('/missing')} style={[styles.ttMissing, { backgroundColor: t.dark ? t.elevated : '#111111' }]} accessibilityRole="button">
                <Text style={styles.ttMissingTag} numberOfLines={1}>{missing.length} MISSING</Text>
                <Text style={styles.ttMissingText} numberOfLines={1}>
                  {[missing[0].cls?.name && (all.find((c) => c.id === missing[0].classId)?.title ?? missing[0].cls?.name), missing[0].name].filter(Boolean).join(' · ')}
                </Text>
                <Text style={styles.ttMissingText}>→</Text>
              </Pressable>
            )}
            <Text style={{ color: t.muted, fontSize: 12, marginTop: 10 }}>Updated {timeAgo(fetchedAt)}</Text>
          </View>
        )}
        <View style={layoutStyles[layout].list}>
          <View style={layout === 'compact' ? [styles.compactBox, { backgroundColor: t.card }] : layoutStyles[layout].inner}>
            {visible.map((c, i) => (
              <ClassItem
                key={c.id}
                c={c}
                t={t}
                layout={layout}
                last={i === visible.length - 1}
                decimals={decimals}
                display={display}
                byGrade={byGrade}
                updated={(c.percent != null && seen[c.id] != null && seen[c.id] !== c.percent) || (newCounts[c.id] ?? 0) > 0}
                newCount={newCounts[c.id] ?? 0}
                gradePts={gradePoints(c.letter, scale)}
                dimmed={customizing && !!selected && selected !== c.id}
                onPress={() => {
                  if (customizing) setSelected(c.id === selected ? null : c.id);
                  else router.push({ pathname: '/class/[id]', params: { id: c.id } });
                }}
                onLongPress={() => router.push({ pathname: '/class-style', params: { id: c.id } })}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      {timetable && !customizing && <NextClassStrip classes={all} />}

      {customizing && (
        <CustomizePanel tab={tab} setTab={setTab} selected={sel} classes={visible} onDone={() => setCustomizing(false)} />
      )}
    </View>
  );
}

interface ItemProps {
  c: DisplayClass;
  t: Palette;
  layout: DashboardLayout;
  last: boolean;
  decimals: number;
  display: string;
  byGrade: boolean;
  updated: boolean;
  newCount: number;
  gradePts: number | null;
  dimmed: boolean;
  onPress(): void;
  onLongPress(): void;
}

/** One class on the dashboard, drawn for the picked layout. */
function ClassItem(p: ItemProps) {
  const { c, t, layout, decimals, display, gradePts } = p;
  const arrow = c.trend === 'up' ? '▲ ' : c.trend === 'down' ? '▼ ' : '';
  const pct = formatPercent(c.percent, decimals);
  const missing = c.missingCount ?? 0;
  const sub = [p.newCount > 0 && `${p.newCount} new`, missing > 0 && `${missing} missing`, c.prefs.hidden && 'Hidden'].filter(Boolean).join(' · ');
  // What the big number shows, and the smaller line under or beside it.
  const main = display === 'points' ? (gradePts == null ? '—' : gradePts.toFixed(1)) : display === 'letter' ? c.letter ?? '—' : pct;
  const second = display === 'both' || display === 'points' ? c.letter ?? '' : '';
  const label = [c.title, pct, c.letter, p.updated && 'updated', sub].filter(Boolean).join(', ');
  const press = {
    onPress: p.onPress,
    onLongPress: p.onLongPress,
    delayLongPress: 350,
    accessibilityRole: 'button' as const,
    accessibilityLabel: label,
    accessibilityHint: 'Long press to change its name or colour',
  };
  const fade = (pressed: boolean) => ({ opacity: p.dimmed ? 0.45 : pressed ? 0.85 : 1 });
  const letterTint = p.byGrade ? gradeColor(c.letter, t.dark) : undefined;

  if (layout === 'cards') {
    const fraction = c.percent == null ? 0 : Math.max(0, Math.min(1, c.percent / 100));
    return (
      <Pressable {...press} style={({ pressed }) => [styles.card, { backgroundColor: t.card }, fade(pressed)]}>
        <View style={styles.cardTop}>
          <View style={[styles.chip, { backgroundColor: c.swatch }]}>
            <Text style={[styles.chipText, { color: c.ink }]}>{c.title.trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {p.updated && <View style={[styles.dot, { backgroundColor: t.accent }]} />}
              <Text style={[styles.cardName, { color: t.text }]} numberOfLines={1}>{c.title}</Text>
            </View>
            {!!(sub || arrow) && <Text style={[styles.cardSub, { color: missing > 0 ? t.bad : t.muted }]} numberOfLines={1}>{sub || (c.trend === 'up' ? 'Trending up' : 'Trending down')}</Text>}
          </View>
          <Text style={[styles.cardPct, { color: t.text }]}>{main}</Text>
          {!!second && (
            <View style={[styles.badge, { backgroundColor: t.elevated }]}>
              <Text style={[styles.badgeText, { color: letterTint ?? t.text }]}>{second}</Text>
            </View>
          )}
        </View>
        <View style={[styles.track, { backgroundColor: t.elevated }]}>
          <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: c.swatch }]} />
        </View>
      </Pressable>
    );
  }

  if (layout === 'timetable') {
    const meta = sub || [c.teacher, c.room && `Rm ${c.room}`].filter(Boolean).join(' · ');
    return (
      <Pressable {...press} style={({ pressed }) => [styles.tt, { borderTopColor: t.text }, fade(pressed)]}>
        <View style={[styles.ttBadge, { backgroundColor: c.swatch }]}>
          <Text narrow style={[styles.ttBadgeText, { color: c.ink }]}>{c.period ?? '·'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text narrow style={[styles.ttName, { color: t.text }]} numberOfLines={1}>{c.title.toUpperCase()}</Text>
            {p.updated && <View style={[styles.dot, { backgroundColor: t.accent }]} />}
          </View>
          {!!meta && <Text style={[styles.cardSub, { color: missing > 0 ? t.bad : t.muted }]} numberOfLines={1}>{meta}</Text>}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.ttPct, { color: t.text }]}>
            {main}
            {!!second && <Text style={[styles.ttLetter, { color: letterTint ?? t.text }]}>  {second}</Text>}
          </Text>
          {!!arrow && <Text style={[styles.ttDelta, { color: c.trend === 'up' ? t.good : t.bad }]}>{c.trend === 'up' ? '▲ up' : '▼ down'}</Text>}
        </View>
      </Pressable>
    );
  }

  if (layout === 'compact') {
    return (
      <Pressable {...press} style={({ pressed }) => [styles.compact, !p.last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }, fade(pressed)]}>
        <Text style={[styles.period, { color: t.muted }]}>{c.period ?? ''}</Text>
        <View style={[styles.compactDot, { backgroundColor: c.swatch }]} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.compactName, { color: t.text }]} numberOfLines={1}>{c.title}</Text>
          {!!sub && <Text style={[styles.cardSub, { color: missing > 0 ? t.bad : t.muted }]} numberOfLines={1}>{sub}</Text>}
        </View>
        {p.updated && <View style={[styles.dot, { backgroundColor: t.accent }]} />}
        <Text style={[styles.compactPct, { color: t.text }]}>{arrow ? <Text style={styles.arrow}>{arrow}</Text> : null}{main}</Text>
        {!!second && <Text style={[styles.compactLetter, { color: letterTint ?? t.text }]}>{second}</Text>}
      </Pressable>
    );
  }

  if (layout === 'tiles') {
    // Transit card: a band in the class colour with the period and name, then the grade on grey.
    const meta = missing > 0 ? `${missing} MISSING` : p.newCount > 0 ? `${p.newCount} NEW` : [c.teacher, c.room && `Rm ${c.room}`].filter(Boolean).join(' · ');
    return (
      <Pressable {...press} style={({ pressed }) => [styles.tile, { backgroundColor: t.card }, fade(pressed)]}>
        <View style={[styles.tileBand, { backgroundColor: c.swatch }]}>
          {!!c.period && <Text narrow style={[styles.tilePeriod, { color: c.ink }]}>{c.period}</Text>}
          <Text narrow style={[styles.tileName, { color: c.ink }]} numberOfLines={1}>{c.title.toUpperCase()}</Text>
          {p.updated && <View style={[styles.dot, { backgroundColor: c.ink }]} />}
        </View>
        <View style={styles.tileBody}>
          <View style={styles.tileBottom}>
            <Text style={[styles.tilePct, { color: t.text }]} numberOfLines={1} adjustsFontSizeToFit>{main}</Text>
            {!!second && <Text style={[styles.tileLetter, { color: letterTint ?? t.text }]}>{second}</Text>}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
            {!!meta && (
              <Text
                narrow={missing > 0 || p.newCount > 0}
                style={[missing > 0 || p.newCount > 0 ? styles.tileFlag : styles.tileMeta, { color: missing > 0 ? t.bad : t.muted }]}
                numberOfLines={1}
              >
                {meta}
              </Text>
            )}
            {!!arrow && <Text narrow style={[styles.tileFlag, { color: c.trend === 'up' ? t.good : t.bad }]}>{c.trend === 'up' ? '▲ UP' : '▼ DOWN'}</Text>}
          </View>
        </View>
      </Pressable>
    );
  }

  // Bold rows
  return (
    <Pressable {...press} style={({ pressed }) => [styles.row, { backgroundColor: c.swatch }, fade(pressed)]}>
      <View style={{ flex: 1, marginRight: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {p.updated && <View style={[styles.dot, { backgroundColor: c.ink }]} />}
          <Text style={[styles.name, { color: c.ink }]} numberOfLines={1}>
            {c.title.toUpperCase()}
          </Text>
        </View>
        {!!sub && <Text style={[styles.sub, { color: c.ink }]}>{sub}</Text>}
      </View>
      <View style={styles.grade}>
        <Text style={[styles.percent, { color: c.ink }]}>
          {arrow && display !== 'letter' ? <Text style={styles.arrow}>{arrow}</Text> : null}
          {main}
        </Text>
        {!!second && <Text style={[display === 'points' ? styles.sub : styles.letter, { color: c.ink }]}>{second}</Text>}
      </View>
    </Pressable>
  );
}

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** "MON DEC 14 · DAY 83 OF 180" */
function todayLabel(firstDay: string, schoolDays: number, now = new Date()): string {
  const date = `${DAYS[now.getDay()]} ${MONTHS[now.getMonth()]} ${now.getDate()}`;
  const n = schoolDayNumber(now, firstDay);
  return n != null && n <= schoolDays ? `${date} · DAY ${n} OF ${schoolDays}` : date;
}

/** The class on now, or up next today, like a departure board. Hidden outside school hours. */
function NextClassStrip({ classes }: { classes: DisplayClass[] }) {
  const dayTypes = useSettings((s) => s.dayTypes);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const w = useMemo(() => {
    const today = new Date(now);
    return classWindow(toDayPeriods(entriesForDay(today, classes, dayTypes), today), now);
  }, [classes, dayTypes, now]);
  const p = w.current ?? w.next;
  if (!p) return null;
  const c = classes.find((x) => x.id === p.classId);
  const time = new Date(w.current ? p.end : p.start);
  const clock = `${time.getHours() % 12 || 12}:${String(time.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={[styles.ttNext, { paddingBottom: 12 }]} accessibilityRole="summary">
      <Text narrow style={styles.ttNextTag}>{w.current ? 'NOW' : 'NEXT'}</Text>
      <View style={[styles.ttNextBadge, { backgroundColor: c?.swatch ?? '#555555' }]}>
        <Text narrow style={{ color: c?.ink ?? '#FFFFFF', fontSize: 13, fontWeight: '700' }}>{p.period}</Text>
      </View>
      <Text narrow style={styles.ttNextName} numberOfLines={1}>
        {[(c?.title ?? p.name).toUpperCase(), p.room && `RM ${p.room}`].filter(Boolean).join(' · ')}
      </Text>
      <Text style={styles.ttNextTime}>{w.current ? `ends ${clock}` : clock}</Text>
    </View>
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
        <Pressable onPress={onDone} style={[styles.done, { backgroundColor: t.text }]}>
          <Text narrow style={{ color: t.background, fontWeight: '700', letterSpacing: 1 }}>DONE</Text>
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
          {SWATCHES.slice(0, 13).map((hex) => (
            <Pressable
              key={hex}
              accessibilityLabel={`Colour ${hex}`}
              accessibilityState={{ selected: selected.swatch === hex }}
              onPress={() => setClassPrefs(selected.id, { color: hex })}
              style={[styles.swatch, { backgroundColor: hex }, selected.swatch === hex && { borderColor: t.text, borderWidth: 3 }]}
            />
          ))}
          <Pressable onPress={() => setClassPrefs(selected.id, { color: undefined })} style={[styles.swatch, styles.swatchReset, { borderColor: t.border }]}>
            <Text style={{ color: t.muted, fontSize: 11 }}>Auto</Text>
          </Pressable>
          <Pressable onPress={() => router.push({ pathname: '/class-style', params: { id: selected.id } })} style={[styles.swatch, styles.swatchReset, { borderColor: t.border }]}>
            <Text style={{ color: t.accent, fontSize: 11, fontWeight: '700' }}>More</Text>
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
  icon: { fontSize: 22, width: 28, textAlign: 'center' },
  act: { fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  gpaPill: { borderWidth: 1.5, borderRadius: 2, paddingHorizontal: 14, paddingVertical: 5 },
  gpaText: { fontWeight: '600', fontSize: 15 },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
  name: { flexShrink: 1, fontSize: 17, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2, opacity: 0.88 },
  dot: { width: 9, height: 9 },
  grade: { alignItems: 'flex-end' },
  percent: { fontSize: 17, fontWeight: '700' },
  arrow: { fontSize: 11 },
  letter: { fontSize: 17, fontWeight: '800' },
  ttTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 8 },
  ttDate: { fontSize: 13, fontWeight: '700', letterSpacing: 1.4 },
  ttIconBtn: { minWidth: 44, height: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  ttHero: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 16 },
  ttGpa: { fontSize: 88, lineHeight: 92, fontWeight: '800', letterSpacing: -3, fontVariant: ['tabular-nums'] },
  ttGpaLabel: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  ttOther: { fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ttMissing: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, paddingHorizontal: 12, paddingVertical: 10 },
  ttMissingTag: { flexShrink: 0, backgroundColor: '#FFD100', color: '#111111', fontSize: 12, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2 },
  ttMissingText: { color: '#FFFFFF', fontSize: 14, flexShrink: 1, flexGrow: 1 },
  tt: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8, borderTopWidth: 1.5 },
  ttBadge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  ttBadgeText: { fontSize: 20, fontWeight: '700' },
  ttName: { flexShrink: 1, fontSize: 22, fontWeight: '700', letterSpacing: 0.2 },
  ttPct: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ttLetter: { fontSize: 15, fontWeight: '800' },
  ttDelta: { fontSize: 12, fontWeight: '700' },
  ttNext: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#111111', paddingHorizontal: 20, paddingTop: 12 },
  ttNextTag: { color: '#FFD100', fontSize: 12, fontWeight: '700', letterSpacing: 1.2 },
  ttNextBadge: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  ttNextName: { flex: 1, color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  ttNextTime: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  card: { borderRadius: 2, paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: { width: 36, height: 36, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '800' },
  cardName: { flexShrink: 1, fontSize: 16, fontWeight: '700' },
  cardSub: { fontSize: 12, marginTop: 1 },
  cardPct: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  badge: { minWidth: 30, borderRadius: 2, paddingHorizontal: 6, paddingVertical: 3, alignItems: 'center' },
  badgeText: { fontSize: 14, fontWeight: '800' },
  track: { height: 6, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 2 },
  compactBox: { borderRadius: 2, overflow: 'hidden' },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8 },
  period: { width: 18, fontSize: 12, textAlign: 'right' },
  compactDot: { width: 10, height: 10 },
  compactName: { fontSize: 15, fontWeight: '600' },
  compactPct: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  compactLetter: { minWidth: 26, textAlign: 'right', fontSize: 15, fontWeight: '800' },
  tile: { flexBasis: '46%', flexGrow: 1, borderRadius: 2, overflow: 'hidden' },
  tileBand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 10, paddingVertical: 6 },
  tilePeriod: { fontSize: 20, fontWeight: '700' },
  tileName: { flexShrink: 1, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
  tileBody: { paddingHorizontal: 10, paddingTop: 10, paddingBottom: 12 },
  tileBottom: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  tilePct: { flexShrink: 1, fontSize: 34, fontWeight: '800', letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  tileLetter: { fontSize: 20, fontWeight: '800' },
  tileMeta: { flexShrink: 1, fontSize: 11 },
  tileFlag: { flexShrink: 0, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  emptyTitle: { fontSize: 22, fontWeight: '700' },
  emptyText: { fontSize: 15, textAlign: 'center' },
  panel: { paddingHorizontal: 12, paddingTop: 12, minHeight: 230 },
  panelBody: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, gap: 8 },
  done: { borderRadius: 2, paddingHorizontal: 14, paddingVertical: 7 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 16, justifyContent: 'center' },
  swatch: { width: 38, height: 38, borderRadius: 2 },
  swatchReset: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 34 },
  missingPill: { borderRadius: 2, paddingHorizontal: 10, paddingVertical: 3 },
  missingText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  banner: { padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { borderWidth: 1, borderRadius: 2, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
});

const layoutStyles: Record<DashboardLayout, { list: object; inner: object }> = {
  timetable: { list: { paddingHorizontal: 20, paddingBottom: 16 }, inner: {} },
  rows: { list: {}, inner: {} },
  cards: { list: { padding: 12 }, inner: { gap: 10 } },
  compact: { list: { padding: 12 }, inner: {} },
  tiles: { list: { paddingHorizontal: 20, paddingBottom: 16 }, inner: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } },
};
