import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { fontFor } from '@/theme/fonts';
import { useTheme } from '@/theme';
import { useAttendance } from '@/features/attendance';

// Simple text glyphs for tab icons, so the app needs no icon font (system font: Archivo has no such symbols).
const glyph = (g: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 20 }}>{g}</Text>;
  };

export default function TabsLayout() {
  const t = useTheme();
  // Badge: absences and tardies in the last two weeks.
  const recent = useAttendance((s) => s.records.filter((r) => r.kind !== 'excused' && Date.now() - new Date(r.date).getTime() < 14 * 86400000).length);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarLabelStyle: { fontFamily: fontFor('600'), fontWeight: 'normal' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Grades', tabBarIcon: glyph('▤') }} />
      <Tabs.Screen name="planner" options={{ title: 'Planner', tabBarIcon: glyph('◷') }} />
      <Tabs.Screen name="attendance" options={{ title: 'Attendance', tabBarIcon: glyph('✓'), tabBarBadge: recent || undefined }} />
    </Tabs>
  );
}
