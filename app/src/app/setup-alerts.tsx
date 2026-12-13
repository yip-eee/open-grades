// Shown once, right after the first sign-in: choose which alerts you want, then allow notifications.
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useSettings } from '@/storage/settings';
import { Button, Card, ToggleRow, READABLE } from '@/components/ui';
import { useTheme } from '@/theme';

export default function SetupAlertsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const alerts = useSettings((s) => s.alerts);
  const update = useSettings((s) => s.update);

  async function finish(allow: boolean) {
    if (allow && Platform.OS !== 'web') {
      try {
        const { status } = await Notifications.requestPermissionsAsync();
        if (status !== 'granted') update({ alerts: { ...alerts, enabled: false } });
      } catch {
        // permission prompt unavailable; alerts stay as chosen and can be changed in Settings
      }
    }
    if (!allow) update({ alerts: { ...alerts, enabled: false } });
    update({ alertsAsked: true });
    router.replace('/');
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top + 24 }}>
      <ScrollView contentContainerStyle={[READABLE, { paddingHorizontal: 20, paddingBottom: 24 }]}>
        <Text narrow style={[styles.title, { color: t.text }]}>WANT A HEADS-UP WHEN GRADES CHANGE?</Text>
        <Text style={[styles.lead, { color: t.muted }]}>
          We check your portal in the background and tell you when something new shows up. You can change this any time in
          Settings.
        </Text>
        <Card style={{ marginTop: 24 }}>
          <ToggleRow title="New scores and grade changes" value={alerts.enabled} onChange={(v) => update({ alerts: { ...alerts, enabled: v } })} />
          <ToggleRow
            last
            title="Absences and tardies"
            value={alerts.attendance ?? true}
            onChange={(v) => update({ alerts: { ...alerts, attendance: v } })}
          />
        </Card>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, gap: 4 }}>
        <Button title="Turn on alerts" onPress={() => void finish(true)} />
        <Button title="Not now" kind="plain" onPress={() => void finish(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 32, fontWeight: '700', lineHeight: 34 },
  lead: { fontSize: 15, lineHeight: 21, marginTop: 10 },
});
