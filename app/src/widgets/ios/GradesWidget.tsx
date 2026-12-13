// iOS home screen grades widget (small, medium, large). SwiftUI through Expo UI.
// The layout function runs in the widget's own runtime: no imports or outside values inside it,
// everything comes in through props (built by ../model.ts).
import { HStack, Image, Link, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  privacySensitive,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GradesWidgetProps } from '../model';

export type GradesWidgetConfig = { focus: string };

const GradesWidget = (props: GradesWidgetProps, env: WidgetEnvironment<GradesWidgetConfig>) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const accent = (dark && props.accentDark) || props.accent;
  const bg = dark ? '#16181D' : '#FFFFFF';
  const muted = dark ? '#9CA3AF' : '#6B7280';
  const family = env.widgetFamily ?? 'systemMedium';
  const focusId = env.configuration && env.configuration.focus ? env.configuration.focus : 'all';
  const rows = props.rows || [];
  const focused = focusId !== 'all' ? rows.find((r) => r.id === focusId) : undefined;

  if (rows.length === 0) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
        <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(accent)]}>Grades</Text>
        <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(muted)]}>{props.empty}</Text>
      </VStack>
    );
  }

  // One class, big: shown when the student picked a class while editing the widget.
  if (focused) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget'), widgetURL(focused.url)]}>
        <HStack spacing={6}>
          <Image systemName="circle.fill" size={9} color={focused.color} />
          <Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), lineLimit(1)]}>{focused.name}</Text>
        </HStack>
        <Spacer />
        <Text modifiers={[font({ size: 40, weight: 'bold', design: 'rounded' }), minimumScaleFactor(0.5), lineLimit(1), privacySensitive()]}>
          {focused.letter}
        </Text>
        <HStack spacing={4}>
          <Text modifiers={[font({ textStyle: 'title3', weight: 'medium', design: 'rounded' }), monospacedDigit(), foregroundStyle(muted), privacySensitive()]}>
            {focused.percent}
          </Text>
          {focused.trend === 'up' ? <Image systemName="arrow.up.right" size={12} color="#16A34A" /> : null}
          {focused.trend === 'down' ? <Image systemName="arrow.down.right" size={12} color="#DC2626" /> : null}
        </HStack>
        <ProgressView value={focused.fraction} modifiers={[tint(focused.color)]} />
        {focused.missing > 0 ? (
          <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle('#DC2626')]}>{`${focused.missing} missing`}</Text>
        ) : null}
      </VStack>
    );
  }

  const limit = family === 'systemSmall' ? 4 : family === 'systemLarge' || family === 'systemExtraLarge' ? 9 : 4;
  const shown = rows.slice(0, limit);
  const compact = family === 'systemSmall';

  return (
    <VStack alignment="leading" spacing={compact ? 5 : 6} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
      <HStack>
        <Text modifiers={[font({ textStyle: 'caption', weight: 'bold' }), foregroundStyle(accent)]}>GRADES</Text>
        <Spacer />
        {compact ? null : <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted)]}>{props.updated}</Text>}
      </HStack>
      {shown.map((r) => (
        // Medium and large widgets open the tapped class; the small one ignores links and uses widgetURL.
        <Link key={r.id} destination={r.url}>
          <HStack spacing={6}>
            <Image systemName="circle.fill" size={7} color={r.color} />
            <Text modifiers={[font({ textStyle: compact ? 'caption' : 'subheadline' }), lineLimit(1)]}>{r.name}</Text>
            <Spacer />
            {r.missing > 0 && !compact ? (
              <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle('#DC2626')]}>{`${r.missing}!`}</Text>
            ) : null}
            <Text
              modifiers={[
                font({ textStyle: compact ? 'caption' : 'subheadline', weight: 'semibold', design: 'rounded' }),
                monospacedDigit(),
                lineLimit(1),
                privacySensitive(),
              ]}>
              {compact ? r.letter : r.grade}
            </Text>
            {r.trend === 'up' ? <Image systemName="arrow.up" size={9} color="#16A34A" /> : null}
            {r.trend === 'down' ? <Image systemName="arrow.down" size={9} color="#DC2626" /> : null}
          </HStack>
        </Link>
      ))}
      {rows.length > shown.length && !compact ? (
        <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted)]}>{`+${rows.length - shown.length} more`}</Text>
      ) : null}
      <Spacer />
    </VStack>
  );
};

export default createWidget<GradesWidgetProps, GradesWidgetConfig>('GradesWidget', GradesWidget, {
  rows: [],
  accent: '#0F766E',
  accentDark: '#14B8A6',
  blurred: false,
  updated: '',
  empty: 'Open Open Grades to sign in',
});
