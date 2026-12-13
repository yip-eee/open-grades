// Square check box drawn with borders (no glyph): an ink-outlined box, filled with ink and a tick when done.
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';

export function Checkbox({ checked, onPress, label }: { checked: boolean; onPress(): void; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.box, { borderColor: checked ? t.muted : t.text, backgroundColor: checked ? t.muted : 'transparent', opacity: pressed ? 0.6 : 1 }]}
    >
      {checked && <View style={[styles.tick, { borderColor: t.background }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: 24, height: 24, borderWidth: 2, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 7, height: 13, borderRightWidth: 2.5, borderBottomWidth: 2.5, transform: [{ rotate: '45deg' }], marginTop: -3 },
});
