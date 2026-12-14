// Small building blocks shared by every screen. Styling is Open Grades' own: neutral cards, one accent colour.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useTheme } from '@/theme';

/**
 * Keeps content to a comfortable reading width on iPad and big Android tablets, centred, instead of
 * stretching rows across a 1,000-point-wide screen. Use as (part of) a ScrollView's contentContainerStyle.
 * On phones it changes nothing.
 */
export const READABLE: ViewStyle = { width: '100%', maxWidth: 720, alignSelf: 'center' };

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text narrow style={[styles.section, { color: t.muted }]}>{children}</Text>
      {right}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  right,
  onPress,
  chevron,
  tone,
  last,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  tone?: 'accent' | 'bad';
  last?: boolean;
}) {
  const t = useTheme();
  const color = tone === 'accent' ? t.accent : tone === 'bad' ? t.bad : t.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !last && { borderBottomColor: t.border, borderBottomWidth: StyleSheet.hairlineWidth }, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.rowMain}>
        {typeof title === 'string' ? <Text style={[styles.rowTitle, { color }]}>{title}</Text> : title}
        {subtitle != null && (typeof subtitle === 'string' ? <Text style={[styles.rowSub, { color: t.muted }]}>{subtitle}</Text> : subtitle)}
      </View>
      {(right != null || chevron) && (
        <View style={styles.rowEnd}>
          {typeof right === 'string' ? <Text style={[styles.rowRight, { color: t.muted }]}>{right}</Text> : right}
          {chevron && <Text style={[styles.chevron, { color: t.muted }]}>›</Text>}
        </View>
      )}
    </Pressable>
  );
}

export function ToggleRow({ title, subtitle, value, onChange, last }: { title: string; subtitle?: string; value: boolean; onChange(v: boolean): void; last?: boolean }) {
  const t = useTheme();
  // A white knob on the light border grey is hard to see, so the off track is a mid grey in light themes.
  const offTrack = t.dark ? t.border : '#8F8F8F';
  return <ListRow title={title} subtitle={subtitle} last={last} right={<Switch value={value} onValueChange={onChange} trackColor={{ true: t.text, false: offTrack }} thumbColor={value ? t.background : '#FFFFFF'} ios_backgroundColor={offTrack} {...({ activeThumbColor: t.background } as object)} />} />;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
  tint,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange(v: T): void;
  style?: StyleProp<ViewStyle>;
  tint?: { bg: string; active: string; text: string; activeText: string };
}) {
  const t = useTheme();
  // Plain: tabs with an underline under the picked one. Tinted (on a class colour): a filled tray.
  if (!tint) {
    return (
      <View style={[styles.tabs, { borderBottomColor: t.border }, style]}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.tab, { borderBottomColor: on ? t.text : 'transparent' }]}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.segText, { color: on ? t.text : t.muted }, on && { fontWeight: '700' }]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }
  const c = tint;
  return (
    <View style={[styles.seg, { backgroundColor: c.bg }, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segItem, on && { backgroundColor: c.active }]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.segText, { color: on ? c.activeText : c.text }, on && { fontWeight: '700' }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled, style }: { title: string; onPress(): void; kind?: 'primary' | 'plain' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  // Ink, not the accent: a solid black (or paper, in dark) bar with narrow capitals, like the rest of the app.
  const bg = disabled ? 'transparent' : kind === 'primary' ? t.text : kind === 'danger' ? t.bad : 'transparent';
  const fg = disabled ? t.muted : kind === 'primary' ? t.background : kind === 'danger' ? '#FFFFFF' : t.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, borderColor: disabled ? t.border : kind === 'plain' ? t.text : bg, opacity: pressed ? 0.75 : 1 }, style]}
    >
      <Text narrow style={[styles.buttonText, { color: fg }]}>{title.toUpperCase()}</Text>
    </Pressable>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, step = 1, format }: { value: number; onChange(v: number): void; min?: number; max?: number; step?: number; format?: (v: number) => string }) {
  const t = useTheme();
  const btn = (label: string, next: number, disabled: boolean) => (
    <Pressable onPress={() => onChange(next)} disabled={disabled} style={[styles.stepBtn, { borderColor: t.border, opacity: disabled ? 0.3 : 1 }]}>
      <Text style={[styles.stepText, { color: t.text }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.stepper}>
      {btn('−', Math.max(min, +(value - step).toFixed(4)), value <= min)}
      <Text style={[styles.stepValue, { color: t.text }]}>{format ? format(value) : value}</Text>
      {btn('+', Math.min(max, +(value + step).toFixed(4)), value >= max)}
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={[styles.field, { borderBottomColor: t.border }]}>
      <Text style={[styles.fieldLabel, { color: t.muted }]}>{label}</Text>
      <TextInput placeholderTextColor={t.muted} {...props} style={[styles.fieldInput, { color: t.text }, props.style]} />
    </View>
  );
}

/** Header row for modal sheets: [left] Title [right]. */
export function SheetHeader({ left, title, right, color }: { left?: ReactNode; title?: string; right?: ReactNode; color?: string }) {
  const t = useTheme();
  return (
    <View style={styles.sheetHeader}>
      <View style={styles.sheetSide}>{left}</View>
      <Text narrow style={[styles.sheetTitle, { color: color ?? t.text }]} numberOfLines={1}>
        {title?.toUpperCase()}
      </Text>
      <View style={[styles.sheetSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function TextButton({ title, onPress, color, bold }: { title: string; onPress(): void; color?: string; bold?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={10}>
      <Text narrow style={{ color: color ?? t.text, fontSize: 15, fontWeight: bold ? '800' : '600', letterSpacing: 0.8 }}>{title.toUpperCase()}</Text>
    </Pressable>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Text narrow style={[styles.emptyTitle, { color: t.text }]}>{title.toUpperCase()}</Text>
      {text ? <Text style={[styles.emptyText, { color: t.muted }]}>{text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 2, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginHorizontal: 16, marginBottom: 16 },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginHorizontal: 20, marginTop: 8, marginBottom: 6 },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  // Wraps: when the right-hand control doesn't fit beside the title (small phones, large text),
  // it drops onto its own line instead of squeezing the title into one word per line.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, columnGap: 10, rowGap: 6 },
  rowMain: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  rowEnd: { marginLeft: 'auto', flexShrink: 0, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13, marginTop: 2 },
  rowRight: { fontSize: 15 },
  chevron: { fontSize: 22, marginLeft: 2 },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 4, borderBottomWidth: 2.5, marginBottom: -StyleSheet.hairlineWidth },
  seg: { flexDirection: 'row', borderRadius: 2, padding: 3 },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 2 },
  segText: { fontSize: 14 },
  button: { borderRadius: 2, borderWidth: 1.5, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center' },
  buttonText: { fontSize: 17, fontWeight: '700', letterSpacing: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepBtn: { width: 36, height: 36, borderRadius: 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '600', marginTop: -2 },
  stepValue: { fontSize: 20, fontWeight: '700', minWidth: 44, textAlign: 'center' },
  field: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  fieldInput: { fontSize: 17, paddingVertical: 2 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  sheetSide: { width: 80 },
  sheetTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', letterSpacing: 1 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyText: { fontSize: 14, textAlign: 'center' },
});
