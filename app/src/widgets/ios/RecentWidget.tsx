// iOS recent-grades widget (medium, large): the newest graded assignments across classes.
import { HStack, Image, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  lineLimit,
  monospacedDigit,
  privacySensitive,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { RecentWidgetProps } from '../model';

const RecentWidget = (props: RecentWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const accent = (dark && props.accentDark) || props.accent;
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const family = env.widgetFamily ?? 'systemMedium';
  const items = (props.items || []).slice(0, family === 'systemLarge' ? 7 : 3);

  return (
    <VStack alignment="leading" spacing={7} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
      <Text modifiers={[font({ textStyle: 'caption', weight: 'heavy' }), foregroundStyle(ink)]}>RECENTLY GRADED</Text>
      {items.length === 0 ? <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(muted)]}>{props.empty}</Text> : null}
      {items.map((it) => (
        // Each row opens its class (medium and large widgets allow a link per row).
        <Link key={it.id} destination={it.url}>
          <HStack spacing={8}>
            <Image systemName="square.fill" size={7} color={it.color} />
            <VStack alignment="leading" spacing={0}>
              <Text modifiers={[font({ textStyle: 'subheadline' }), lineLimit(1)]}>{it.name}</Text>
              <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted), lineLimit(1)]}>
                {it.date ? `${it.className} · ${it.date}` : it.className}
              </Text>
            </VStack>
            <Spacer />
            <VStack alignment="trailing" spacing={0}>
              <Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), monospacedDigit(), privacySensitive()]}>{it.percent}</Text>
              <Text modifiers={[font({ textStyle: 'caption2' }), monospacedDigit(), foregroundStyle(muted), privacySensitive()]}>{it.score}</Text>
            </VStack>
          </HStack>
        </Link>
      ))}
      <Spacer />
    </VStack>
  );
};

export default createWidget<RecentWidgetProps>('RecentWidget', RecentWidget, {
  items: [],
  accent: '#0F766E',
  accentDark: '#14B8A6',
  blurred: false,
  empty: 'No graded work yet',
});
