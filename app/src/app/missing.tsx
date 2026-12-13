// Missing work across every class.
import { Linking, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { useTheme } from '@/theme';
import { mailto, teacherEmail, useMissing } from '@/features/changes';
import { useDisplayClasses } from '@/components/grades/colors';
import { parseDay } from '@/components/class/weeks';
import { Card, Empty, ListRow, READABLE } from '@/components/ui';

export default function MissingScreen() {
  const t = useTheme();
  const missing = useMissing();
  const classes = useDisplayClasses(true);
  const byClass = classes.map((c) => ({ c, items: missing.filter((a) => a.classId === c.id) })).filter((g) => g.items.length);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.background }} contentContainerStyle={[READABLE, { paddingVertical: 16 }]}>
      {byClass.length === 0 && <Empty title="Nothing missing" text="Nice. Missing assignments from every class show up here." />}
      {byClass.map(({ c, items }) => (
        <View key={c.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginBottom: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.swatch }} />
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{c.title}</Text>
            <Text
              style={{ color: t.accent, fontSize: 13 }}
              onPress={() =>
                Linking.openURL(mailto(teacherEmail(c), `Missing work in ${c.name}`, `Hi${c.teacher ? ` ${c.teacher}` : ''},\n\nI'm missing: ${items.map((a) => a.name).join(', ')}.\n\n`))
              }
            >
              Email teacher
            </Text>
          </View>
          <Card>
            {items.map((a, i) => (
              <ListRow
                key={a.id}
                last={i === items.length - 1}
                chevron
                title={a.name}
                subtitle={`${a.category}${a.dueDate ? ` · due ${parseDay(a.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}`}
                right={a.maxPoints != null ? `${a.maxPoints} pts` : undefined}
                onPress={() => router.push({ pathname: '/assignment', params: { classId: a.classId, id: a.id } })}
              />
            ))}
          </Card>
        </View>
      ))}
    </ScrollView>
  );
}
