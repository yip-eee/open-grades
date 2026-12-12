// iOS recent-grades widget (medium, large): the newest graded assignments across classes.
import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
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
  const bg = dark ? '#16181D' : '#FFFFFF';
  const muted = dark ? '#9CA3AF' : '#6B7280';
  const family = env.widgetFamily ?? 'systemMedium';
  const items = (props.items || []).slice(0, family === 'systemLarge' ? 7 : 3);

  return (
    <VStack alignment="leading" spacing={7} modifiers={[containerBackground(bg, 'widget'), widgetURL('opengrades://')]}>
      <Text modifiers={[font({ textStyle: 'caption', weight: 'bold' }), foregroundStyle(props.accent)]}>RECENTLY GRADED</Text>
      {items.length === 0 ? <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(muted)]}>{props.empty}</Text> : null}
      {items.map((it) => (
        <HStack key={it.id} spacing={8}>
          <Image systemName="circle.fill" size={7} color={it.color} />
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ textStyle: 'subheadline' }), lineLimit(1)]}>{it.name}</Text>
            <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted), lineLimit(1)]}>
              {it.date ? `${it.className} · ${it.date}` : it.className}
            </Text>
          </VStack>
          <Spacer />
          <VStack alignment="trailing" spacing={0}>
            <Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold', design: 'rounded' }), monospacedDigit(), privacySensitive()]}>{it.percent}</Text>
            <Text modifiers={[font({ textStyle: 'caption2' }), monospacedDigit(), foregroundStyle(muted), privacySensitive()]}>{it.score}</Text>
          </VStack>
        </HStack>
      ))}
      <Spacer />
    </VStack>
  );
};

export default createWidget<RecentWidgetProps>('RecentWidget', RecentWidget, {
  items: [],
  accent: '#0F766E',
  blurred: false,
  empty: 'No graded work yet',
});
