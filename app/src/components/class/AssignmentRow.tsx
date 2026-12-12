// One assignment on the class screen. In calculator mode a selected row grows a slider and score tools.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Assignment } from '@/core/types';
import { Slider } from '@/components/Slider';
import { NumberPad } from '@/components/NumberPad';
import { formatPercent } from '@/components/grades/colors';

export function scoreText(a: Assignment): { pct: string; pts: string } {
  if (a.excused) return { pct: 'Excused', pts: '' };
  if (a.points == null) return { pct: a.missing ? 'Missing' : '—', pts: a.maxPoints != null ? `—/${a.maxPoints}` : '' };
  if (a.extraCredit || !a.maxPoints) return { pct: 'Extra', pts: `+${a.points}` };
  const p = (a.points / a.maxPoints) * 100;
  return { pct: formatPercent(p, 0), pts: `${+a.points.toFixed(2)}/${a.maxPoints}` };
}

export function AssignmentRow({
  a,
  subtitle,
  onPress,
  selected,
  calc,
  edited,
  dropped,
  mock,
  isNew,
  onScore,
  onDrop,
  onReset,
}: {
  a: Assignment;
  subtitle: string;
  onPress(): void;
  selected?: boolean;
  calc?: boolean;
  edited?: boolean;
  dropped?: boolean;
  mock?: boolean;
  isNew?: boolean;
  onScore?(points: number, maxPoints: number): void;
  onDrop?(): void;
  onReset?(): void;
}) {
  const s = scoreText(a);
  const [typing, setTyping] = useState(false);
  const max = a.maxPoints ?? 10;

  return (
    <View style={selected && styles.selected}>
      <Pressable onPress={onPress} style={({ pressed }) => [styles.row, dropped && { opacity: 0.45 }, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {isNew && <View style={styles.dot} />}
            <Text style={[styles.name, dropped && styles.strike, { flexShrink: 1 }]} numberOfLines={2}>
              {a.name}
            </Text>
          </View>
          <View style={styles.tags}>
            <Text style={styles.sub}>{subtitle}</Text>
            {isNew && <Text style={styles.tag}>NEW</Text>}
            {a.missing && <Text style={styles.tag}>MISSING</Text>}
            {mock && <Text style={styles.tag}>MOCK</Text>}
            {edited && !mock && <Text style={styles.tag}>EDITED</Text>}
            {a.comment && !calc && <Text style={styles.sub}> · 💬</Text>}
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.pct}>{s.pct}</Text>
          {s.pts ? <Text style={styles.sub}>{s.pts}</Text> : null}
        </View>
      </Pressable>

      {calc && selected && (
        <View style={styles.tools}>
          <Slider value={a.points ?? 0} max={max} step={max >= 50 ? 1 : 0.5} color="#FFFFFF" onChange={(v) => onScore?.(v, max)} />
          {typing ? (
            <NumberPad
              initial={a.points != null ? String(a.points) : ''}
              max={max}
              onCancel={() => setTyping(false)}
              onDone={(v) => {
                onScore?.(v, max);
                setTyping(false);
              }}
            />
          ) : (
            <Pressable style={styles.toolBtn} onPress={() => setTyping(true)}>
              <Text style={styles.toolText}>Type score in</Text>
            </Pressable>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable style={[styles.toolBtn, { flex: 1 }]} onPress={onDrop}>
              <Text style={styles.toolText}>{mock ? 'Remove mock assignment' : dropped ? 'Put back' : 'Drop assignment'}</Text>
            </Pressable>
            {edited && !mock && (
              <Pressable style={[styles.toolBtn, { flex: 1 }]} onPress={onReset}>
                <Text style={styles.toolText}>Real score</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.35)' },
  selected: { backgroundColor: 'rgba(255,255,255,0.14)' },
  name: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  strike: { textDecorationLine: 'line-through' },
  tags: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 2, gap: 6 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
  tag: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', borderRadius: 4, paddingHorizontal: 4, overflow: 'hidden' },
  pct: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  tools: { paddingHorizontal: 18, paddingBottom: 12, gap: 8 },
  toolBtn: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)', borderRadius: 8, paddingVertical: 7, alignItems: 'center' },
  toolText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
});
