import { Tabs } from 'expo-router';
import { Text, View, type ColorValue } from 'react-native';
import { fontFor } from '@/theme/fonts';
import { useTheme } from '@/theme';
import { useAttendance } from '@/features/attendance';

// Tabs are words only, like a printed timetable's header: the open tab is darker, bolder and underlined.
function label(title: string, count?: number) {
  return function TabLabel({ focused, color }: { focused: boolean; color: ColorValue }) {
    return (
      <View style={{ alignItems: 'center', paddingTop: 6 }}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={{
            color,
            fontFamily: fontFor(focused ? '800' : '600'),
            fontSize: 14,
            textDecorationLine: focused ? 'underline' : 'none',
            textDecorationColor: color,
          }}
        >
          {title}
          {count ? <Text style={{ color: '#D0021B', fontFamily: fontFor('800') }}>{`  ${count}`}</Text> : null}
        </Text>
      </View>
    );
  };
}

export default function TabsLayout() {
  const t = useTheme();
  // Absences and tardies in the last two weeks, shown as a count after "Attendance".
  const recent = useAttendance((s) => s.records.filter((r) => r.kind !== 'excused' && Date.now() - new Date(r.date).getTime() < 14 * 86400000).length);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.text,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: { backgroundColor: t.background, borderTopColor: t.text, borderTopWidth: 1.5 },
        tabBarIconStyle: { display: 'none' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Grades', tabBarLabel: label('Grades') }} />
      <Tabs.Screen name="planner" options={{ title: 'Planner', tabBarLabel: label('Planner') }} />
      <Tabs.Screen name="todo" options={{ title: 'To-do', tabBarLabel: label('To-do') }} />
      <Tabs.Screen
        name="attendance"
        options={{ title: 'Attendance', tabBarLabel: label('Attendance', recent), tabBarAccessibilityLabel: recent ? `Attendance, ${recent} recent` : 'Attendance' }}
      />
    </Tabs>
  );
}
