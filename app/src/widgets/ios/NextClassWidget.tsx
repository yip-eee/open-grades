// iOS next-class widget: home screen (small, medium) and Lock Screen (circular, rectangular, inline).
// The app writes a timeline with one entry per bell, so it stays right all day without the app running.
import { AccessoryWidgetBackground, Gauge, HStack, Image, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  labelsHidden,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { NextClassWidgetProps } from '../model';

const NextClassWidget = (props: NextClassWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const accent = (dark && props.accentDark) || props.accent;
  const bg = dark ? '#0E0E0C' : '#F2F0EB';
  const ink = dark ? '#F2F0EB' : '#111111';
  const muted = dark ? '#A8A49A' : '#55524C';
  const family = env.widgetFamily ?? 'systemSmall';
  const live = props.state === 'class' || props.state === 'passing' || props.state === 'before';
  const range = live ? { lower: new Date(props.startMs), upper: new Date(props.endMs) } : undefined;
  const verb = props.state === 'class' ? 'left' : 'until';

  // ----- Lock Screen -----
  if (family === 'accessoryInline') {
    return (
      <HStack modifiers={[widgetURL(props.url)]}>
        {range ? (
          <Text timerInterval={range} countsDown>{''}</Text>
        ) : null}
        <Text>{live ? ` ${props.title}` : props.headline}</Text>
      </HStack>
    );
  }
  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(props.url), containerBackground('clear', 'widget')]}>
        <AccessoryWidgetBackground />
        {range ? (
          // A timer text instead of a ring: the circular ProgressView's countdown label overflows the circle.
          <VStack spacing={1}>
            <Text modifiers={[font({ size: 10, weight: 'semibold' }), lineLimit(1)]}>{props.period ? `P${props.period}` : verb.toUpperCase()}</Text>
            <Text
              timerInterval={range}
              countsDown
              modifiers={[font({ size: 14, weight: 'semibold' }), monospacedDigit(), multilineTextAlignment('center'), frame({ maxWidth: 50 })]}>
              {''}
            </Text>
          </VStack>
        ) : (
          <Gauge value={0} modifiers={[gaugeStyle('circular')]}>
            <Image systemName="checkmark" size={14} />
          </Gauge>
        )}
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(props.url), containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ textStyle: 'caption2', weight: 'semibold' })]}>{props.headline.toUpperCase()}</Text>
        <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(1)]}>{live ? props.title : props.headline}</Text>
        {range ? (
          <HStack spacing={4}>
            <Text timerInterval={range} countsDown modifiers={[font({ textStyle: 'caption' }), monospacedDigit()]}>{''}</Text>
            <Text modifiers={[font({ textStyle: 'caption' }), lineLimit(1)]}>{props.room ? `${verb} · ${props.room}` : verb}</Text>
          </HStack>
        ) : null}
      </VStack>
    );
  }

  // ----- Home screen -----
  if (!live) {
    return (
      <VStack
        alignment="leading"
        spacing={6}
        modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(bg, 'widget'), widgetURL(props.url)]}>
        <Text modifiers={[font({ textStyle: 'caption', weight: 'heavy' }), foregroundStyle(ink)]}>SCHEDULE</Text>
        <Spacer />
        <Image systemName={props.state === 'done' ? 'checkmark.circle.fill' : 'moon.zzz.fill'} size={26} color={accent} />
        <Text modifiers={[font({ textStyle: 'headline' })]}>{props.headline}</Text>
      </VStack>
    );
  }

  const header = (
    <HStack>
      <Text modifiers={[font({ textStyle: 'caption', weight: 'heavy' }), foregroundStyle(ink)]}>{props.headline.toUpperCase()}</Text>
      <Spacer />
      {props.period ? <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted)]}>{`Period ${props.period}`}</Text> : null}
    </HStack>
  );
  const main = (
    <VStack alignment="leading" spacing={3}>
      <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(2)]}>{props.title}</Text>
      {props.room ? <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{`Room ${props.room}`}</Text> : null}
      <Text timerInterval={range} countsDown modifiers={[font({ size: 26, weight: 'semibold' }), monospacedDigit(), foregroundStyle(accent)]}>
        {''}
      </Text>
      <ProgressView timerInterval={range} countsDown modifiers={[tint(accent), labelsHidden()]}>{null}</ProgressView>
    </VStack>
  );

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget'), widgetURL(props.url)]}>
        {header}
        <Spacer />
        {main}
      </VStack>
    );
  }

  const upcoming = (props.upcoming || []).slice(0, family === 'systemMedium' ? 3 : 6);
  return (
    <HStack alignment="top" spacing={14} modifiers={[containerBackground(bg, 'widget'), widgetURL(props.url)]}>
      <VStack alignment="leading" spacing={4}>
        {header}
        <Spacer />
        {main}
      </VStack>
      <VStack alignment="leading" spacing={6}>
        <Text modifiers={[font({ textStyle: 'caption', weight: 'bold' }), foregroundStyle(muted)]}>LATER</Text>
        {upcoming.length === 0 ? (
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted), multilineTextAlignment('leading')]}>Last class today</Text>
        ) : null}
        {upcoming.map((u) => (
          <HStack key={u.id} spacing={6}>
            <Image systemName="square.fill" size={6} color={u.color} />
            <Text modifiers={[font({ textStyle: 'caption' }), lineLimit(1)]}>{u.title}</Text>
            <Spacer />
            <Text modifiers={[font({ textStyle: 'caption2' }), monospacedDigit(), foregroundStyle(muted)]}>{u.time}</Text>
          </HStack>
        ))}
        <Spacer />
      </VStack>
    </HStack>
  );
};

export default createWidget<NextClassWidgetProps>('NextClassWidget', NextClassWidget, {
  state: 'none',
  headline: 'Open Open Grades',
  title: '',
  room: '',
  period: '',
  startMs: 0,
  endMs: 0,
  timeRange: '',
  nextTitle: '',
  nextRoom: '',
  nextTime: '',
  upcoming: [],
  accent: '#0F766E',
  accentDark: '#14B8A6',
  url: 'opengrades://planner',
});
