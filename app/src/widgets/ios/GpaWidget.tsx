// iOS GPA widget: home screen (small) and Lock Screen (circular, rectangular, inline).
import { Gauge, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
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
  const bg = dark ? '#16181D' : '#FFFFFF';
  const muted = dark ? '#9CA3AF' : '#6B7280';
  const family = env.widgetFamily ?? 'systemSmall';
  const url = 'opengrades://gpa';

  if (family === 'accessoryInline') {
    return <Text modifiers={[widgetURL(url), privacySensitive()]}>{`GPA ${props.primary}`}</Text>;
  }
  if (family === 'accessoryCircular') {
    return (
      <Gauge
        value={props.value}
        min={0}
        max={props.max}
        currentValueLabel={<Text modifiers={[font({ size: 13, weight: 'semibold', design: 'rounded' }), minimumScaleFactor(0.6), privacySensitive()]}>{props.primary}</Text>}
        modifiers={[gaugeStyle('circularCapacity'), widgetURL(url), containerBackground('clear', 'widget')]}>
        <Text>GPA</Text>
      </Gauge>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ textStyle: 'caption2', weight: 'semibold' })]}>GPA</Text>
        <HStack spacing={10}>
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ textStyle: 'title3', weight: 'semibold', design: 'rounded' }), monospacedDigit(), privacySensitive()]}>{props.unweighted}</Text>
            <Text modifiers={[font({ textStyle: 'caption2' })]}>Unweighted</Text>
          </VStack>
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ textStyle: 'title3', weight: 'semibold', design: 'rounded' }), monospacedDigit(), privacySensitive()]}>{props.weighted}</Text>
            <Text modifiers={[font({ textStyle: 'caption2' })]}>Weighted</Text>
          </VStack>
        </HStack>
      </VStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget'), widgetURL(url)]}>
      <Text modifiers={[font({ textStyle: 'caption', weight: 'bold' }), foregroundStyle(props.accent)]}>GPA</Text>
      <Spacer />
      <Text modifiers={[font({ size: 40, weight: 'bold', design: 'rounded' }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.5), privacySensitive()]}>
        {props.primary}
      </Text>
      <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{props.primaryLabel}</Text>
      <Gauge value={props.value} min={0} max={props.max} modifiers={[gaugeStyle('linearCapacity'), tint(props.accent)]}>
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
  blurred: false,
});
