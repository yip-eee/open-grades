// Android GPA widget.
import { Box, Column, LinearProgressIndicator, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GpaWidgetProps } from '../model';

const GpaWidget = (props: GpaWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const fg = ink;
  const line = dark ? '#3A3A3A' : '#D9D9D9';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const other = props.primaryLabel === 'Unweighted' ? `Weighted ${props.weighted}` : `Unweighted ${props.unweighted}`;

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL('opengrades://gpa')]}>
      <Text color={ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 12, fontWeight: 'bold', letterSpacing: 1.2 }}>TERM GPA</Text>
      <Spacer modifiers={[height(5)]} />
      <Box modifiers={[fillMaxWidth(), height(2), background(ink)]}>{null}</Box>
      <Spacer modifiers={[height(10)]} />
      <Text color={fg} style={{ fontSize: 44, fontWeight: 'bold' }}>{props.primary}</Text>
      <Text color={muted} style={{ fontSize: 12 }}>{`${props.primaryLabel} · ${other}`}</Text>
      <Spacer modifiers={[height(8)]} />
      <LinearProgressIndicator progress={props.max > 0 ? props.value / props.max : 0} color={ink} trackColor={line} modifiers={[fillMaxWidth(), height(4)]} />
    </Column>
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
  accent: '#0039A6', accentDark: '#6E8FD6',
  blurred: false,
});
