// Edit one class: nickname, colour (swatches or any hex), show on the dashboard, alerts.
// Opened by long-pressing a class on the dashboard, or the pencil on the class screen. Changes save as you go.
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '@/storage/settings';
import { useTheme } from '@/theme';
import { normalizeHex } from '@/theme/palettes';
import { SWATCHES, formatPercent, useDisplayClass } from '@/components/grades/colors';
import { Card, Empty, ListRow, SectionLabel, SheetHeader, TextButton, ToggleRow } from '@/components/ui';

export default function ClassStyleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const cls = useDisplayClass(id);
  const decimals = useSettings((s) => s.decimals);
  const { setClassPrefs } = useSettings.getState();
  const [hex, setHex] = useState('');

  if (!cls) return <Empty title="Class not found" />;

  const custom = cls.prefs.color;
  const typed = normalizeHex(hex);
  const applyHex = () => {
    if (typed) setClassPrefs(cls.id, { color: typed });
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ paddingTop: Platform.OS === 'android' ? insets.top : 0 }}>
        <SheetHeader title="Edit class" right={<TextButton title="Done" bold onPress={() => router.back()} />} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {/* Live preview as a Timetable row */}
        <View style={[styles.preview, { borderColor: t.text }]} accessibilityLabel={`Preview: ${cls.title}`}>
          <View style={[styles.badge, { backgroundColor: cls.swatch }]}>
            <Text narrow style={[styles.badgeText, { color: cls.ink }]}>{cls.period ?? '·'}</Text>
          </View>
          <View style={{ flex: 1, marginHorizontal: 12 }}>
            <Text narrow style={[styles.previewName, { color: t.text }]} numberOfLines={1}>
              {cls.title.toUpperCase()}
            </Text>
            {cls.title !== cls.name && <Text style={[styles.previewSub, { color: t.muted }]} numberOfLines={1}>{cls.name}</Text>}
          </View>
          <Text style={[styles.previewPct, { color: t.text }]}>
            {formatPercent(cls.percent, decimals)} <Text style={{ fontSize: 15 }}>{cls.letter ?? ''}</Text>
          </Text>
        </View>

        <SectionLabel>Nickname</SectionLabel>
        <Card>
          <TextInput
            value={cls.prefs.nickname ?? ''}
            onChangeText={(v) => setClassPrefs(cls.id, { nickname: v || undefined })}
            placeholder={cls.name}
            placeholderTextColor={t.muted}
            accessibilityLabel="Nickname"
            autoCorrect={false}
            maxLength={40}
            returnKeyType="done"
            style={[styles.input, { color: t.text }]}
          />
          <Text style={[styles.help, { color: t.muted, borderTopColor: t.border }]}>
            Shown on the dashboard, widgets and alerts. Leave empty to use the portal name: {cls.name}
          </Text>
        </Card>

        <SectionLabel right={custom ? <TextButton title="Auto" onPress={() => setClassPrefs(cls.id, { color: undefined })} /> : undefined}>Colour</SectionLabel>
        <Card style={{ padding: 14 }}>
          <View style={styles.swatches}>
            {SWATCHES.map((c) => {
              const on = cls.swatch === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => setClassPrefs(cls.id, { color: c })}
                  accessibilityLabel={`Colour ${c}`}
                  accessibilityState={{ selected: on }}
                  hitSlop={2}
                  style={[styles.swatch, { backgroundColor: c }, on && { borderWidth: 3, borderColor: t.text }]}
                />
              );
            })}
          </View>
          <View style={[styles.hexRow, { borderTopColor: t.border }]}>
            <View style={[styles.hexPreview, { backgroundColor: typed ?? cls.swatch, borderColor: t.border }]} />
            <TextInput
              value={hex}
              onChangeText={setHex}
              onSubmitEditing={applyHex}
              placeholder={cls.swatch}
              placeholderTextColor={t.muted}
              accessibilityLabel="Custom colour, as a hex code"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              returnKeyType="done"
              style={[styles.hexInput, { color: t.text }]}
            />
            <TextButton title="Use" bold onPress={applyHex} color={typed ? t.accent : t.muted} />
          </View>
          {!custom && <Text style={{ color: t.muted, fontSize: 13, marginTop: 6 }}>Using the automatic colour from your palette.</Text>}
        </Card>

        <Card>
          <ToggleRow title="Show on dashboard" value={!cls.prefs.hidden} onChange={(v) => setClassPrefs(cls.id, { hidden: !v })} />
          <ToggleRow title="Grade alerts for this class" value={cls.prefs.notify !== false} onChange={(notify) => setClassPrefs(cls.id, { notify })} />
          <ListRow
            last
            tone="accent"
            title="Reset name and colour"
            onPress={() => {
              setClassPrefs(cls.id, { nickname: undefined, color: undefined });
              setHex('');
            }}
          />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { marginHorizontal: 16, marginTop: 4, marginBottom: 16, minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: 1.5, borderBottomWidth: 1.5 },
  badge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 20, fontWeight: '700' },
  previewName: { fontSize: 22, fontWeight: '700' },
  previewSub: { fontSize: 12, marginTop: 2 },
  previewPct: { fontSize: 22, fontWeight: '700' },
  input: { fontSize: 17, paddingHorizontal: 16, paddingVertical: 14 },
  help: { fontSize: 13, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  swatch: { width: 40, height: 40, borderRadius: 2 },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  hexPreview: { width: 28, height: 28, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth },
  hexInput: { flex: 1, fontSize: 16, paddingVertical: 8, fontVariant: ['tabular-nums'] },
});
