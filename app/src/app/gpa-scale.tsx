// Grade points per letter. Turn on +/- to make A- worth less than A, and so on.
import { ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { lettersByCutoff } from '@/core/grades';
import { useSettings, type GpaSettings } from '@/storage/settings';
import { useTheme } from '@/theme';
import { buildScale } from '@/features/gpa';
import { Card, ListRow, SectionLabel, Stepper, ToggleRow } from '@/components/ui';

const BASE = ['A', 'B', 'C', 'D', 'F'] as const;

export default function GpaScaleScreen() {
  const t = useTheme();
  const g = useSettings((s) => s.gpa);
  const { setGpa } = useSettings.getState();
  const scale = buildScale(g);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.background }} contentContainerStyle={{ paddingVertical: 16 }}>
      <Card>
        <ToggleRow last title="Use +/- grading" subtitle="A- = 3.7, B+ = 3.3 and so on" value={g.plusMinus} onChange={(plusMinus) => setGpa({ plusMinus })} />
      </Card>
      <SectionLabel>Grade points</SectionLabel>
      <Card>
        {BASE.map((letter, i) => (
          <ListRow
            key={letter}
            last={i === BASE.length - 1}
            title={letter}
            right={
              <Stepper
                value={g.points[letter]}
                step={0.1}
                min={0}
                max={6}
                format={(v) => v.toFixed(2)}
                onChange={(v) => setGpa({ points: { ...g.points, [letter]: v } as GpaSettings['points'] })}
              />
            }
          />
        ))}
      </Card>
      <SectionLabel>Letter cutoffs</SectionLabel>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 8 }}>
          {lettersByCutoff(scale).map((l) => (
            <Text key={l.letter} style={{ color: t.text, width: '30%', fontSize: 14 }}>
              {l.letter}: {l.cutoff}%+ = {scale.points[l.letter]?.toFixed(1)}
            </Text>
          ))}
        </View>
      </Card>
      <Text style={{ color: t.muted, fontSize: 12, marginHorizontal: 20 }}>Weighted and UC GPA add 1 point for honors, AP and IB courses with a C or better.</Text>
    </ScrollView>
  );
}
