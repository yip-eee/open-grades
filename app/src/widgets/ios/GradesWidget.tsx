// iOS home screen grades widget (small, medium, large). SwiftUI through Expo UI.
// The layout function runs in the widget's own runtime: no imports or outside values inside it,
// everything comes in through props (built by ../model.ts).
// Looks like the app's Timetable dashboard: numbered period squares, Archivo Narrow capitals, ink rules.
// The Archivo fonts are bundled into the widget extension by plugins/withWidgetFonts.js.
import { HStack, Link, Rectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  layoutPriority,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  privacySensitive,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GradesWidgetProps } from '../model';

export type GradesWidgetConfig = { focus: string };

const GradesWidget = (props: GradesWidgetProps, env: WidgetEnvironment<GradesWidgetConfig>) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const line = dark ? '#3A3A3A' : '#D9D9D9';
  const good = dark ? '#4ADE80' : '#15803D';
  const bad = dark ? '#F87171' : '#C8102E';
  const family = env.widgetFamily ?? 'systemMedium';
  const focusId = env.configuration && env.configuration.focus ? env.configuration.focus : 'all';
  const rows = props.rows || [];
  const focused = focusId !== 'all' ? rows.find((r) => r.id === focusId) : undefined;

  const header = (title: string, right: string) => (
    <VStack alignment="leading" spacing={5}>
      <HStack>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), kerning(1.2), foregroundStyle(ink)]}>{title}</Text>
        <Spacer />
        <Text modifiers={[font({ family: 'ArchivoNarrow-SemiBold', size: 12 }), foregroundStyle(muted)]}>{right}</Text>
      </HStack>
      <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: 1.5, maxHeight: 1.5 }), foregroundStyle(ink)]} />
    </VStack>
  );

  if (rows.length === 0) {
    return (
      <VStack alignment="leading" spacing={8} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
        {header('GRADES', '')}
        <Text modifiers={[font({ family: 'Archivo-Regular', size: 13 }), foregroundStyle(muted)]}>{props.empty}</Text>
        <Spacer />
      </VStack>
    );
  }

  // One class, big, on its own colour: shown when the student picked a class while editing the widget.
  if (focused) {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[containerBackground(focused.color, 'widget'), widgetURL(focused.url)]}>
        <HStack>
          <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), kerning(1.2), foregroundStyle(focused.ink)]}>
            {focused.period ? `PERIOD ${focused.period}` : 'CLASS'}
          </Text>
          <Spacer />
          {focused.trend === 'up' ? <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), foregroundStyle(focused.ink)]}>▲ UP</Text> : null}
          {focused.trend === 'down' ? <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), foregroundStyle(focused.ink)]}>▼ DOWN</Text> : null}
        </HStack>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 21 }), foregroundStyle(focused.ink), lineLimit(2), minimumScaleFactor(0.7)]}>
          {focused.name.toUpperCase()}
        </Text>
        <Spacer />
        <HStack alignment="lastTextBaseline">
          <Text modifiers={[font({ family: 'Archivo-Bold', size: 42 }), kerning(-1.5), monospacedDigit(), foregroundStyle(focused.ink), lineLimit(1), minimumScaleFactor(0.5), privacySensitive()]}>
            {focused.percent}
          </Text>
          <Spacer />
          <Text modifiers={[font({ family: 'Archivo-ExtraBold', size: 30 }), foregroundStyle(focused.ink), privacySensitive()]}>{focused.letter}</Text>
        </HStack>
        {focused.missing > 0 ? (
          <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 11 }), kerning(0.8), foregroundStyle('#111111'), padding({ horizontal: 5, vertical: 1 }), background('#FFD100')]}>
            {`${focused.missing} MISSING`}
          </Text>
        ) : null}
      </VStack>
    );
  }

  const compact = family === 'systemSmall';
  const large = family === 'systemLarge' || family === 'systemExtraLarge';
  // Small and medium widgets have about 126pt of height inside their margins: the header plus three rows.
  // More rows push the header off the top edge.
  const shown = rows.slice(0, large ? 7 : 3);
  const more = rows.length - shown.length;
  const missing = rows.reduce((n, r) => n + r.missing, 0);

  return (
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
      {header('GRADES', compact ? props.updated.replace('Updated ', '') : !large && more > 0 ? `${props.updated} · +${more} MORE` : props.updated)}
      {large && missing > 0 ? (
        <HStack spacing={8} modifiers={[padding({ horizontal: 9, vertical: 6 }), background(dark ? '#262626' : '#111111'), padding({ top: 8 })]}>
          <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 11 }), kerning(0.8), foregroundStyle('#111111'), padding({ horizontal: 5, vertical: 1 }), background('#FFD100')]}>
            {`${missing} MISSING`}
          </Text>
          <Text modifiers={[font({ family: 'Archivo-SemiBold', size: 12 }), foregroundStyle('#FFFFFF'), lineLimit(1)]}>Open the app to see what's missing</Text>
          <Spacer />
        </HStack>
      ) : null}
      {shown.map((r, i) => (
        // Medium and large widgets open the tapped class; the small one ignores links and uses widgetURL.
        <Link key={r.id} destination={r.url}>
          <VStack spacing={0}>
            <HStack spacing={8} modifiers={[padding({ vertical: large ? 7 : 4 })]}>
              <Text
                modifiers={[
                  font({ family: 'ArchivoNarrow-Bold', size: compact ? 12 : 13 }),
                  foregroundStyle(r.ink),
                  frame({ width: compact ? 18 : 20, height: compact ? 18 : 20 }),
                  background(r.color),
                ]}>
                {r.period || '·'}
              </Text>
              <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: compact ? 14 : 15 }), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(compact ? 0.6 : 0.75), layoutPriority(1)]}>{r.name.toUpperCase()}</Text>
              <Spacer />
              {r.missing > 0 && !compact ? (
                <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 11 }), foregroundStyle(bad)]}>{`${r.missing} MISSING`}</Text>
              ) : null}
              <Text modifiers={[font({ family: 'Archivo-Bold', size: compact ? 14 : 15 }), monospacedDigit(), foregroundStyle(ink), lineLimit(1), privacySensitive()]}>
                {compact ? r.letter : r.grade}
              </Text>
              {!compact && r.trend === 'up' ? <Text modifiers={[font({ size: 9 }), foregroundStyle(good)]}>▲</Text> : null}
              {!compact && r.trend === 'down' ? <Text modifiers={[font({ size: 9 }), foregroundStyle(bad)]}>▼</Text> : null}
            </HStack>
            {i < shown.length - 1 ? <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: 1, maxHeight: 1 }), foregroundStyle(line)]} /> : null}
          </VStack>
        </Link>
      ))}
      {more > 0 && large ? (
        <Text modifiers={[font({ family: 'ArchivoNarrow-SemiBold', size: 11 }), foregroundStyle(muted), padding({ top: 4 })]}>{`+${more} MORE`}</Text>
      ) : null}
      <Spacer />
    </VStack>
  );
};

export default createWidget<GradesWidgetProps, GradesWidgetConfig>('GradesWidget', GradesWidget, {
  rows: [],
  accent: '#0039A6',
  accentDark: '#6E8FD6',
  blurred: false,
  updated: '',
  empty: 'Open Open Grades to sign in',
});
