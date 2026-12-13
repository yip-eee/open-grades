// On-screen number pad for typing a score in what-if mode (works the same on every platform).
import { useMemo, useState } from 'react';
import { useClassInk, type ClassInk } from '@/components/class/ink';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

export function NumberPad({ initial, max, onDone, onCancel }: { initial: string; max: number; onDone(v: number): void; onCancel(): void }) {
  const ink = useClassInk();
  const styles = useMemo(() => makeStyles(ink), [ink]);
  const [v, setV] = useState(initial);
  const press = (k: string) => {
    if (k === '⌫') return setV(v.slice(0, -1));
    if (k === '.' && v.includes('.')) return;
    if (v.length >= 7) return;
    setV(v === '0' && k !== '.' ? k : v + k);
  };
  const n = parseFloat(v);
  return (
    <View style={styles.wrap}>
      <View style={styles.display}>
        <Text style={styles.value}>{v || '0'}</Text>
        <Text style={styles.max}>/ {max}</Text>
        {Number.isFinite(n) && max > 0 && <Text style={styles.max}>  ({((n / max) * 100).toFixed(1)}%)</Text>}
      </View>
      <View style={styles.grid}>
        {KEYS.map((k) => (
          <Pressable key={k} onPress={() => press(k)} style={({ pressed }) => [styles.key, pressed && { opacity: 0.6 }]}>
            <Text style={styles.keyText}>{k}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={onCancel} style={[styles.action, { flex: 1 }]}>
          <Text style={styles.actionText}>Cancel</Text>
        </Pressable>
        <Pressable onPress={() => setV(String(max))} style={[styles.action, { flex: 1 }]}>
          <Text style={styles.actionText}>Full marks</Text>
        </Pressable>
        <Pressable onPress={() => Number.isFinite(n) && onDone(n)} style={[styles.action, styles.primary, { flex: 1 }]}>
          <Text style={[styles.actionText, { color: ink.onMark }]}>Set</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (ink: ClassInk) =>
  StyleSheet.create({
  wrap: { gap: 8 },
  display: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  value: { color: ink.fg, fontSize: 28, fontWeight: '800' },
  max: { color: ink.sub, fontSize: 15, marginLeft: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  key: { width: '32%', flexGrow: 1, paddingVertical: 10, borderRadius: 2, backgroundColor: ink.soft, alignItems: 'center' },
  keyText: { color: ink.fg, fontSize: 20, fontWeight: '600' },
  action: { borderWidth: 1, borderColor: ink.line, borderRadius: 2, paddingVertical: 8, alignItems: 'center' },
  primary: { backgroundColor: ink.mark },
  actionText: { color: ink.fg, fontSize: 14, fontWeight: '700' },
});
