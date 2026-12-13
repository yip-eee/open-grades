// iOS next-class widget: home screen (small, medium) and Lock Screen (circular, rectangular, inline).
// The app writes a timeline with one entry per bell, so it stays right all day without the app running.
import { AccessoryWidgetBackground, Gauge, HStack, Image, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  kerning,
  labelsHidden,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { NextClassWidgetProps } from '../model';

const NextClassWidget = (props: NextClassWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const accent = (dark && props.accentDark) || props.accent;
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const line = dark ? '#3A3A3A' : '#D9D9D9';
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
            <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 11 }), lineLimit(1)]}>{props.period ? `P${props.period}` : verb.toUpperCase()}</Text>
            <Text
              timerInterval={range}
              countsDown
              modifiers={[font({ family: 'Archivo-Bold', size: 14 }), monospacedDigit(), multilineTextAlignment('center'), frame({ maxWidth: 50 })]}>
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
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 11 }), kerning(1.2)]}>{live ? props.headline.toUpperCase() : 'SCHEDULE'}</Text>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 17 }), lineLimit(1)]}>{(live ? props.title : props.headline).toUpperCase()}</Text>
        {range ? (
          <HStack spacing={4}>
            <Text timerInterval={range} countsDown modifiers={[font({ textStyle: 'caption' }), monospacedDigit()]}>{''}</Text>
            <Text modifiers={[font({ textStyle: 'caption' }), lineLimit(1)]}>{props.room ? `${verb} · ${props.room}` : verb}</Text>
          </HStack>
        ) : null}
      </VStack>
    );
  }

  // ----- Home screen: Timetable look (period squares, Archivo Narrow, ink rules) -----
  const rule = (h: number, c: string) => <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: h, maxHeight: h }), foregroundStyle(c)]} />;
  const header = (title: string, right: string) => (
    <VStack alignment="leading" spacing={5}>
      <HStack>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), kerning(1.2), foregroundStyle(ink)]}>{title}</Text>
        <Spacer />
        <Text modifiers={[font({ family: 'ArchivoNarrow-SemiBold', size: 12 }), foregroundStyle(muted)]}>{right}</Text>
      </HStack>
      {rule(1.5, ink)}
    </VStack>
  );

  if (!live) {
    return (
      <VStack
        alignment="leading"
        spacing={6}
        modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(bg, 'widget'), widgetURL(props.url)]}>
        {header('SCHEDULE', '')}
        <Spacer />
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 24 }), foregroundStyle(ink), lineLimit(2)]}>{props.headline.toUpperCase()}</Text>
      </VStack>
    );
  }

  const main = (
    <VStack alignment="leading" spacing={3}>
      <HStack spacing={7} modifiers={[padding({ top: 8 })]}>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 15 }), foregroundStyle(props.ink), frame({ width: 24, height: 24 }), background(props.color)]}>
          {props.period || '·'}
        </Text>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 18 }), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(0.7)]}>{props.title.toUpperCase()}</Text>
      </HStack>
      {props.room ? <Text modifiers={[font({ family: 'Archivo-Regular', size: 11 }), foregroundStyle(muted)]}>{`Room ${props.room} · ${props.timeRange}`}</Text> : null}
      <Spacer />
      <Text timerInterval={range} countsDown modifiers={[font({ family: 'Archivo-Bold', size: 36 }), kerning(-1), monospacedDigit(), foregroundStyle(ink)]}>
        {''}
      </Text>
      <ProgressView timerInterval={range} countsDown modifiers={[tint(ink), labelsHidden()]}>{null}</ProgressView>
    </VStack>
  );
  const title = props.state === 'class' ? 'NOW' : 'UP NEXT';

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[containerBackground(bg, 'widget'), widgetURL(props.url)]}>
        {header(title, props.period ? `Period ${props.period}` : '')}
        {main}
      </VStack>
    );
  }

  const upcoming = (props.upcoming || []).slice(0, family === 'systemMedium' ? 3 : 6);
  return (
    <HStack alignment="top" spacing={14} modifiers={[containerBackground(bg, 'widget'), widgetURL(props.url)]}>
      <VStack alignment="leading" spacing={0}>
        {header(title, props.period ? `P${props.period}` : '')}
        {main}
      </VStack>
      <VStack alignment="leading" spacing={0}>
        {header('LATER', '')}
        {upcoming.length === 0 ? (
          <Text modifiers={[font({ family: 'Archivo-Regular', size: 12 }), foregroundStyle(muted), padding({ top: 6 })]}>Last class today</Text>
        ) : null}
        {upcoming.map((u, i) => (
          <VStack key={u.id} spacing={0}>
            <HStack spacing={7} modifiers={[padding({ vertical: 5 })]}>
              <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), foregroundStyle(u.ink), frame({ width: 18, height: 18 }), background(u.color)]}>
                {u.period || '·'}
              </Text>
              <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 13 }), foregroundStyle(ink), lineLimit(1)]}>{u.title.toUpperCase()}</Text>
              <Spacer />
              <Text modifiers={[font({ family: 'Archivo-SemiBold', size: 11 }), monospacedDigit(), foregroundStyle(ink)]}>{u.time}</Text>
            </HStack>
            {i < upcoming.length - 1 ? rule(1, line) : null}
          </VStack>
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
  accent: '#0039A6',
  accentDark: '#6E8FD6',
  color: '#0039A6',
  ink: '#FFFFFF',
  url: 'opengrades://planner',
});
