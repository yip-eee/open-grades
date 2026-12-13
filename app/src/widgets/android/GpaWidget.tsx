// Android GPA widget.
import { CircularProgressIndicator, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, height, openURL, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GpaWidgetProps } from '../model';

const GpaWidget = (props: GpaWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const fg = dark ? '#F4F4F5' : '#18181B';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const other = props.primaryLabel === 'Unweighted' ? `Weighted ${props.weighted}` : `Unweighted ${props.unweighted}`;

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL('opengrades://gpa')]}>
      <Text color={ink} style={{ fontSize: 12, fontWeight: 'bold' }}>GPA</Text>
      <Spacer modifiers={[height(6)]} />
      <Row verticalAlignment="center">
        <CircularProgressIndicator
          progress={props.max > 0 ? props.value / props.max : 0}
          color={(dark && props.accentDark) || props.accent}
          trackColor={dark ? '#2A2D34' : '#E5E7EB'}
          modifiers={[size(44, 44)]}
        />
        <Spacer modifiers={[width(12)]} />
        <Column>
          <Text color={fg} style={{ fontSize: 30, fontWeight: 'bold' }}>{props.primary}</Text>
          <Text color={muted} style={{ fontSize: 12 }}>{props.primaryLabel}</Text>
        </Column>
      </Row>
      <Spacer modifiers={[height(8)]} />
      <Text color={muted} style={{ fontSize: 12 }}>{other}</Text>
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
  accent: '#0F766E', accentDark: '#14B8A6',
  blurred: false,
});
