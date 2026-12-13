// iOS recent-grades widget (medium, large): the newest graded assignments across classes.
// Same look as the app: period squares, Archivo Narrow capitals, ink rules.
import { HStack, Link, Rectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  monospacedDigit,
  padding,
  privacySensitive,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { RecentWidgetProps } from '../model';

const RecentWidget = (props: RecentWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const line = dark ? '#3A3A3A' : '#D9D9D9';
  const family = env.widgetFamily ?? 'systemMedium';
  const items = (props.items || []).slice(0, family === 'systemLarge' ? 7 : 3);

  return (
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
      <VStack alignment="leading" spacing={5}>
        <HStack>
          <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), kerning(1.2), foregroundStyle(ink)]}>RECENTLY GRADED</Text>
          <Spacer />
        </HStack>
        <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: 1.5, maxHeight: 1.5 }), foregroundStyle(ink)]} />
      </VStack>
      {items.length === 0 ? (
        <Text modifiers={[font({ family: 'Archivo-Regular', size: 13 }), foregroundStyle(muted), padding({ top: 8 })]}>{props.empty}</Text>
      ) : null}
      {items.map((it, i) => (
        // Each row opens its class (medium and large widgets allow a link per row).
        <Link key={it.id} destination={it.url}>
          <VStack spacing={0}>
            <HStack spacing={9} modifiers={[padding({ vertical: 5 })]}>
              <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 13 }), foregroundStyle(it.ink), frame({ width: 20, height: 20 }), background(it.color)]}>
                {it.period || '·'}
              </Text>
              <VStack alignment="leading" spacing={0}>
                <Text modifiers={[font({ family: 'Archivo-Bold', size: 13 }), foregroundStyle(ink), lineLimit(1)]}>{it.name}</Text>
                <Text modifiers={[font({ family: 'ArchivoNarrow-SemiBold', size: 11 }), kerning(0.4), foregroundStyle(muted), lineLimit(1)]}>
                  {it.date ? `${it.className.toUpperCase()} · ${it.date.toUpperCase()}` : it.className.toUpperCase()}
                </Text>
              </VStack>
              <Spacer />
              <VStack alignment="trailing" spacing={0}>
                <Text modifiers={[font({ family: 'Archivo-Bold', size: 15 }), monospacedDigit(), foregroundStyle(ink), privacySensitive()]}>{it.percent}</Text>
                <Text modifiers={[font({ family: 'Archivo-Regular', size: 10 }), monospacedDigit(), foregroundStyle(muted), privacySensitive()]}>{it.score}</Text>
              </VStack>
            </HStack>
            {i < items.length - 1 ? <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: 1, maxHeight: 1 }), foregroundStyle(line)]} /> : null}
          </VStack>
        </Link>
      ))}
      <Spacer />
    </VStack>
  );
};

export default createWidget<RecentWidgetProps>('RecentWidget', RecentWidget, {
  items: [],
  accent: '#0039A6',
  accentDark: '#6E8FD6',
  blurred: false,
  empty: 'No graded work yet',
});
