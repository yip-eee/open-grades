// Settings: appearance, alerts, privacy, school calendar, accounts. Everything here is free.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useGrades } from '@/state/grades';
import { useUi } from '@/state/ui';
import { useSettings, type GradeDisplay, type ThemeMode } from '@/storage/settings';
import { useTheme } from '@/theme';
import { addDays, dayKey } from '@/features/planner';
import { loadDemoData } from '@/mock/demo';
import { useAttendance } from '@/features/attendance';
import { refresh, signOut } from '@/sync/refresh';
import { linkTodoSync, syncTodos, useTodoSync, type TodoSyncStatus } from '@/sync/todo-sync';
import { loadDistrict } from '@/storage/district';
import { parseDay } from '@/components/class/weeks';
import { LAYOUTS, PALETTES, PALETTE_IDS, paletteColors, type DashboardLayout } from '@/theme/palettes';
import { Card, Field, ListRow, Segmented, SectionLabel, Stepper, ToggleRow, READABLE } from '@/components/ui';

const ACCENTS = ['#0039A6', '#D0021B', '#0F766E', '#7C3AED', '#DB2777', '#EA580C', '#475569'];

// Mini pictures of each dashboard layout: [width, height, radius] of the four blocks, and how they flow.
const LAYOUT_THUMBS: Record<DashboardLayout, { w: number; h: number; r: number; gap: number; row?: boolean }> = {
  rows: { w: 54, h: 13, r: 0, gap: 0 },
  cards: { w: 54, h: 11, r: 3, gap: 3 },
  compact: { w: 8, h: 8, r: 1, gap: 5 },
  tiles: { w: 25, h: 20, r: 2, gap: 4, row: true },
  timetable: { w: 54, h: 9, r: 0, gap: 5 },
};

export default function SettingsScreen() {
  const t = useTheme();
  const s = useSettings();
  const syncStatus = useTodoSync((x) => x.status);
  const classes = useGrades((x) => x.classes);
  const [confirmLogout, setConfirmLogout] = useState(false);
  // The "tap again" warning goes away on its own, so a stray tap later can't delete everything.
  useEffect(() => {
    if (!confirmLogout) return;
    const id = setTimeout(() => setConfirmLogout(false), 4000);
    return () => clearTimeout(id);
  }, [confirmLogout]);
  const [school, setSchool] = useState<string | null>(null);
  // Re-read when grades change, which happens after picking a school and signing in.
  const fetchedAt = useGrades((x) => x.fetchedAt);
  useEffect(() => {
    loadDistrict()
      .then((d) => setSchool(d?.name ?? null))
      .catch(() => setSchool(null));
  }, [fetchedAt]);

  const customize = () => {
    useUi.getState().setCustomizing(true);
    router.navigate('/');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.background }} contentContainerStyle={[READABLE, { paddingVertical: 16, paddingBottom: 48 }]}>
      <SectionLabel>Appearance</SectionLabel>
      <Card>
        <ListRow title="Customize class colours, names and order" subtitle="Tip: long-press a class to edit it" chevron onPress={customize} tone="accent" />
        <View style={styles.block}>
          <Text style={[styles.label, { color: t.muted }]}>Dashboard layout</Text>
          <View style={styles.layouts}>
            {LAYOUTS.map((l) => {
              const on = s.layout === l.id;
              const g = LAYOUT_THUMBS[l.id];
              const colors = paletteColors(s.palette);
              return (
                <Pressable
                  key={l.id}
                  onPress={() => s.update({ layout: l.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`${l.name} layout`}
                  accessibilityState={{ selected: on }}
                  style={[styles.layout, { backgroundColor: t.elevated, borderColor: on ? t.text : 'transparent' }]}
                >
                  <View style={[styles.thumb, { flexDirection: g.row ? 'row' : 'column', gap: g.gap }]}>
                    {colors.slice(0, 4).map((c) =>
                      l.id === 'timetable' ? (
                        // Period square + class name rule, like a departure board row.
                        <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <View style={{ width: 9, height: 9, backgroundColor: c }} />
                          <View style={{ flex: 1, height: 3, backgroundColor: t.text }} />
                        </View>
                      ) : l.id === 'tiles' ? (
                        // Transit card: a colour band on top of a grey block.
                        <View key={c} style={{ width: g.w, height: g.h, borderRadius: g.r, overflow: 'hidden', backgroundColor: t.card }}>
                          <View style={{ height: 6, backgroundColor: c }} />
                        </View>
                      ) : (
                        <View key={c} style={{ width: g.w, height: g.h, borderRadius: g.r, backgroundColor: c }} />
                      ),
                    )}
                  </View>
                  <Text narrow style={{ color: t.text, fontSize: 13, fontWeight: on ? '700' : '600', textDecorationLine: on ? 'underline' : 'none' }}>{l.name.toUpperCase()}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={styles.block}>
          <Text style={[styles.label, { color: t.muted }]}>Class colours</Text>
          {PALETTE_IDS.map((id) => {
            const on = s.palette === id;
            return (
              <Pressable
                key={id}
                onPress={() => s.update({ palette: id })}
                accessibilityRole="button"
                accessibilityLabel={`${PALETTES[id].name} palette`}
                accessibilityState={{ selected: on }}
                style={styles.paletteRow}
              >
                <Text style={{ flex: 1, color: t.text, fontSize: 15, fontWeight: on ? '700' : '400' }}>{PALETTES[id].name}</Text>
                {PALETTES[id].colors.slice(0, 6).map((c) => (
                  <View key={c} style={[styles.paletteDot, { backgroundColor: c, borderColor: t.border }]} />
                ))}
                <Text narrow style={{ width: 44, textAlign: 'right', color: t.text, fontWeight: '700', fontSize: 12, letterSpacing: 0.8 }}>{on ? 'IN USE' : ''}</Text>
              </Pressable>
            );
          })}
          <Text style={{ color: t.muted, fontSize: 12 }}>Classes you gave their own colour keep it.</Text>
        </View>
        <View style={styles.block}>
          <Text style={[styles.label, { color: t.muted }]}>Theme</Text>
          <Segmented
            value={s.theme}
            onChange={(theme: ThemeMode) => s.update({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'black', label: 'Black' },
            ]}
          />
        </View>
        <View style={styles.block}>
          <Text style={[styles.label, { color: t.muted }]}>Accent colour</Text>
          <View style={styles.swatches}>
            {ACCENTS.map((hex) => (
              <Pressable key={hex} accessibilityLabel={`Accent ${hex}`} accessibilityState={{ selected: s.accent === hex }} hitSlop={4} onPress={() => s.update({ accent: hex })} style={[styles.swatch, { backgroundColor: hex }, s.accent === hex && { borderWidth: 3, borderColor: t.text }]} />
            ))}
          </View>
        </View>
        <View style={styles.block}>
          <Text style={[styles.label, { color: t.muted }]}>Show grades as</Text>
          <Segmented
            value={s.gradeDisplay}
            onChange={(gradeDisplay: GradeDisplay) => s.update({ gradeDisplay })}
            options={[
              { value: 'both', label: '% and letter' },
              { value: 'percent', label: 'Percent' },
              { value: 'letter', label: 'Letter' },
              { value: 'points', label: '4.0' },
            ]}
          />
        </View>
        <ToggleRow title="Colour letters by grade" subtitle="A green to F red, in the Timetable, Cards and Compact layouts" value={s.gradeColors} onChange={(gradeColors) => s.update({ gradeColors })} />
        <ListRow title="Decimal places" right={<Stepper value={s.decimals} min={0} max={2} onChange={(v) => s.update({ decimals: v as 0 | 1 | 2 })} />} />
        <ListRow last title="Reset appearance to defaults" tone="accent" onPress={s.resetAppearance} />
      </Card>

      <SectionLabel>Grade alerts</SectionLabel>
      <Card>
        <ToggleRow title="Notify me when grades change" value={s.alerts.enabled} onChange={(enabled) => s.update({ alerts: { ...s.alerts, enabled } })} />
        <ListRow
          title="Only if a class drops below"
          subtitle="0 = any grade"
          right={<Stepper value={s.alerts.onlyBelowPercent ?? 0} min={0} max={100} step={5} format={(v) => (v ? `${v}%` : 'Off')} onChange={(v) => s.update({ alerts: { ...s.alerts, onlyBelowPercent: v || undefined } })} />}
        />
        <ListRow
          title="Ignore changes smaller than"
          right={<Stepper value={s.alerts.minChangePercent ?? 0} min={0} max={10} step={0.5} format={(v) => (v ? `${v}%` : 'Off')} onChange={(v) => s.update({ alerts: { ...s.alerts, minChangePercent: v || undefined } })} />}
        />
        <ToggleRow
          title="Absence and tardy alerts"
          value={s.alerts.attendance !== false}
          onChange={(attendance) => s.update({ alerts: { ...s.alerts, attendance } })}
        />
        <ListRow last title="Classes to alert about" subtitle={`${classes.filter((c) => s.classes[c.id]?.notify !== false).length} of ${classes.length}`} />
        {classes.map((c, i) => (
          <ToggleRow
            key={c.id}
            last={i === classes.length - 1}
            title={`   ${s.classes[c.id]?.nickname || c.name}`}
            value={s.classes[c.id]?.notify !== false}
            onChange={(notify) => s.setClassPrefs(c.id, { notify })}
          />
        ))}
      </Card>

      <SectionLabel>Privacy</SectionLabel>
      <Card>
        <ToggleRow title="Lock with Face ID or fingerprint" value={s.privacyLock} onChange={(privacyLock) => s.update({ privacyLock })} />
        <ToggleRow last title="Hide grades in widgets" value={s.blurInWidgets} onChange={(blurInWidgets) => s.update({ blurInWidgets })} />
      </Card>

      <SectionLabel>GPA and school year</SectionLabel>
      <Card>
        <ListRow title="GPA calculator" chevron onPress={() => router.push('/gpa')} />
        <ListRow title="Credits per class" right={<Stepper value={s.gpa.defaultCredits} min={0.5} max={10} step={0.5} onChange={(defaultCredits) => s.setGpa({ defaultCredits })} />} />
        <ListRow
          title="First day of school"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable hitSlop={8} onPress={() => s.update({ firstDayOfSchool: dayKey(addDays(parseDay(s.firstDayOfSchool), -1)) })}>
                <Text style={{ color: t.accent, fontSize: 22 }}>‹</Text>
              </Pressable>
              <Text style={{ color: t.text }}>{parseDay(s.firstDayOfSchool).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
              <Pressable hitSlop={8} onPress={() => s.update({ firstDayOfSchool: dayKey(addDays(parseDay(s.firstDayOfSchool), 1)) })}>
                <Text style={{ color: t.accent, fontSize: 22 }}>›</Text>
              </Pressable>
            </View>
          }
        />
        <ListRow last title="School days in the year" right={<Stepper value={s.schoolDays} min={100} max={200} step={1} onChange={(schoolDays) => s.update({ schoolDays })} />} />
      </Card>

      <SectionLabel>Accounts</SectionLabel>
      <Card>
        <ListRow title={`School: ${school ?? 'not set'}`} right={<Text style={{ color: t.accent, fontSize: 15 }}>Change</Text>} onPress={() => router.push('/choose-school')} />
        <ListRow title={classes.length ? 'Signed in to Aeries' : 'Not signed in'} subtitle={classes.length ? `${classes.length} classes` : undefined} />
        <ListRow title="Refresh grades now" tone="accent" onPress={() => refresh('pull')} />
        <ListRow title="Switch account" tone="accent" onPress={() => router.push({ pathname: '/connect', params: { mode: 'add' } })} />
        <ListRow
          last
          tone="bad"
          title={confirmLogout ? 'Tap again to log out and delete grades' : 'Log out from all accounts'}
          onPress={() => {
            if (!confirmLogout) return setConfirmLogout(true);
            useAttendance.getState().setRecords([]);
            setConfirmLogout(false);
            signOut(); // clears the saved login, saved grades, widgets and the nudge registration
          }}
        />
      </Card>

      <SectionLabel>Faster alerts (optional)</SectionLabel>
      <Card>
        <ToggleRow title="Use a nudge server" subtitle="Wakes the app to check grades more often. Grades never leave your phone." value={s.nudgeServer.enabled} onChange={(enabled) => s.update({ nudgeServer: { ...s.nudgeServer, enabled } })} />
        {s.nudgeServer.enabled && (
          <Field label="Server URL" autoCapitalize="none" keyboardType="url" value={s.nudgeServer.url ?? ''} onChangeText={(url) => s.update({ nudgeServer: { ...s.nudgeServer, url } })} placeholder="https://…" />
        )}
      </Card>

      <SectionLabel>To-do list</SectionLabel>
      <Card>
        <ToggleRow
          last
          title="Sync to-dos across devices"
          subtitle={todoSyncSubtitle(s.todoSync, syncStatus)}
          value={s.todoSync}
          onChange={(todoSync) => {
            s.update({ todoSync });
            if (todoSync) void linkTodoSync().then(() => syncTodos());
          }}
        />
      </Card>

      <SectionLabel>Demo</SectionLabel>
      <Card>
        <ListRow last title="Load demo data" subtitle="Made-up classes to try every screen" tone="accent" onPress={loadDemoData} />
      </Card>

      <Text style={[styles.footer, { color: t.muted }]}>
        Open Grades {Constants.expoConfig?.version ?? ''} · free, no subscription. Your grades and password stay on this phone.
      </Text>
      <View style={styles.footerDots}>
        {paletteColors(s.palette).map((c) => (
          <View key={c} style={[styles.dot, { backgroundColor: c }]} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  swatches: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  swatch: { width: 36, height: 36, borderRadius: 2 },
  layouts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  layout: { flexBasis: '30%', flexGrow: 1, alignItems: 'center', gap: 6, borderRadius: 2, borderWidth: 2, paddingVertical: 8 },
  thumb: { width: 54, height: 56, flexWrap: 'wrap', alignContent: 'flex-start' },
  paletteRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  paletteDot: { width: 16, height: 16, borderRadius: 1, borderWidth: 1 },
  footer: { textAlign: 'center', fontSize: 12, marginHorizontal: 32, marginTop: 8 },
  footerDots: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: 10 },
  dot: { width: 6, height: 6, },
});

/** One line under the to-do sync switch: what it does, or why it isn't syncing yet. */
function todoSyncSubtitle(on: boolean, status: TodoSyncStatus): string {
  if (!on) return 'Off. Your to-do list stays on this device only.';
  if (status === 'not-linked') return 'Starts after your next grade refresh. Uses your school sign-in, never your password.';
  if (status === 'offline') return "Couldn't reach the sync server. Your list is saved here and syncs later.";
  if (status === 'error') return 'Sync hit a problem. Your list is saved here and syncs later.';
  return 'Same list on every device you sign in on. Uses your school sign-in, never your password.';
}
