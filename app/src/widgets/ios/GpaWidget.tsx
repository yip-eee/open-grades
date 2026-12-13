// iOS GPA widget: home screen (small) and Lock Screen (circular, rectangular, inline).
import { Gauge, HStack, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  privacySensitive,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GpaWidgetProps } from '../model';

const GpaWidget = (props: GpaWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const accent = (dark && props.accentDark) || props.accent;
  const bg = dark ? '#16181D' : '#FFFFFF';
  const muted = dark ? '#9CA3AF' : '#6B7280';
  const family = env.widgetFamily ?? 'systemSmall';
  const url = 'opengrades://gpa';

  if (family === 'accessoryInline') {
    return <Text modifiers={[widgetURL(url), privacySensitive()]}>{`GPA ${props.primary}`}</Text>;
  }
  if (family === 'accessoryCircular') {
    // The value sits on top of the ring: the gauge's own currentValueLabel slot doesn't show here.
    return (
      <ZStack modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Gauge value={props.value} min={0} max={props.max} modifiers={[gaugeStyle('circularCapacity')]}>
          {null}
        </Gauge>
        <VStack spacing={0}>
          <Text modifiers={[font({ size: 15, weight: 'semibold', design: 'rounded' }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.6), privacySensitive()]}>
            {props.primary}
          </Text>
          <Text modifiers={[font({ size: 9, weight: 'medium' })]}>GPA</Text>
        </VStack>
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    const value = [font({ size: 22, weight: 'semibold', design: 'rounded' }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.6), privacySensitive()];
    const label = [font({ textStyle: 'caption2' }), lineLimit(1), minimumScaleFactor(0.7)];
    const column = frame({ maxWidth: 10000, alignment: 'leading' });
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ textStyle: 'caption2', weight: 'semibold' })]}>GPA</Text>
        <HStack spacing={8}>
          <VStack alignment="leading" spacing={0} modifiers={[column]}>
            <Text modifiers={value}>{props.unweighted}</Text>
            <Text modifiers={label}>Unweighted</Text>
          </VStack>
          <VStack alignment="leading" spacing={0} modifiers={[column]}>
            <Text modifiers={value}>{props.weighted}</Text>
            <Text modifiers={label}>Weighted</Text>
          </VStack>
        </HStack>
      </VStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget'), widgetURL(url)]}>
      <Text modifiers={[font({ textStyle: 'caption', weight: 'bold' }), foregroundStyle(accent)]}>GPA</Text>
      <Spacer />
      <Text modifiers={[font({ size: 40, weight: 'bold', design: 'rounded' }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.5), privacySensitive()]}>
        {props.primary}
      </Text>
      <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{props.primaryLabel}</Text>
      <Gauge value={props.value} min={0} max={props.max} modifiers={[gaugeStyle('linearCapacity'), tint(accent)]}>
        {null}
      </Gauge>
      <HStack>
        <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted)]}>
          {props.primaryLabel === 'Unweighted' ? `W ${props.weighted}` : `UW ${props.unweighted}`}
        </Text>
        <Spacer />
        <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(muted)]}>{`${props.classes} classes`}</Text>
      </HStack>
    </VStack>
  );
};

export default createWidget<GpaWidgetProps>('GpaWidget', GpaWidget, {
  unweighted: '—',
  weighted: '—',
  value: 0,
  max: 4,
  primaryLabel: 'Unweighted',
  primary: '—',
  classes: 0,
  accent: '#0F766E',
  accentDark: '#14B8A6',
  blurred: false,
});
