// iOS GPA widget: home screen (small) and Lock Screen (circular, rectangular, inline).
import { Gauge, HStack, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  kerning,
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
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const line = dark ? '#3A3A3A' : '#D9D9D9';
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
          <Text modifiers={[font({ family: 'Archivo-Bold', size: 15 }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.6), privacySensitive()]}>
            {props.primary}
          </Text>
          <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 9 })]}>GPA</Text>
        </VStack>
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    const value = [font({ family: 'Archivo-Bold', size: 22 }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.6), privacySensitive()];
    const label = [font({ family: 'Archivo-Regular', size: 11 }), lineLimit(1), minimumScaleFactor(0.7)];
    const column = frame({ maxWidth: 10000, alignment: 'leading' });
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 11 }), kerning(1.2)]}>TERM GPA</Text>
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

  // Home screen: the dashboard's big GPA, Archivo Bold, ink rule header, ink progress line.
  const fraction = props.max > 0 ? Math.max(0, Math.min(1, props.value / props.max)) : 0;
  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget'), widgetURL(url)]}>
      <HStack>
        <Text modifiers={[font({ family: 'ArchivoNarrow-Bold', size: 12 }), kerning(1.2), foregroundStyle(ink)]}>TERM GPA</Text>
        <Spacer />
        <Text modifiers={[font({ family: 'ArchivoNarrow-SemiBold', size: 12 }), foregroundStyle(muted)]}>{`${props.classes} classes`}</Text>
      </HStack>
      <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: 1.5, maxHeight: 1.5 }), foregroundStyle(ink)]} />
      <Spacer />
      <Text modifiers={[font({ family: 'Archivo-Bold', size: 50 }), kerning(-2), monospacedDigit(), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(0.5), privacySensitive()]}>
        {props.primary}
      </Text>
      <HStack>
        <Text modifiers={[font({ family: 'Archivo-Regular', size: 11 }), foregroundStyle(muted)]}>{props.primaryLabel}</Text>
        <Spacer />
        <Text modifiers={[font({ family: 'Archivo-Bold', size: 12 }), foregroundStyle(ink), privacySensitive()]}>
          {props.primaryLabel === 'Unweighted' ? `${props.weighted} wtd` : `${props.unweighted} unw`}
        </Text>
      </HStack>
      <ZStack alignment="leading" modifiers={[frame({ maxWidth: 10000, minHeight: 4, maxHeight: 4 })]}>
        <Rectangle modifiers={[foregroundStyle(line)]} />
        <Rectangle modifiers={[foregroundStyle(ink), frame({ width: 138 * fraction, height: 4 })]} />
      </ZStack>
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
  accent: '#0039A6',
  accentDark: '#6E8FD6',
  blurred: false,
});
