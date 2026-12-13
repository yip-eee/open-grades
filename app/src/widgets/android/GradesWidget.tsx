// Android home screen grades widget (resizable). Jetpack Compose (Glance) through Expo UI.
// Only Box, Column, Row, Text, Spacer, progress indicators and a few modifiers work in Android widgets.
import { Box, Column, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, size, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GradesWidgetProps } from '../model';

const GradesWidget = (props: GradesWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const fg = ink;
  const line = dark ? '#3A3A3A' : '#D9D9D9';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const rows = (props.rows || []).slice(0, 12);

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL('opengrades://')]}>
      <Row modifiers={[fillMaxWidth()]}>
        <Text color={ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 12, fontWeight: 'bold', letterSpacing: 1.2 }}>GRADES</Text>
        <Spacer modifiers={[width(8)]} />
        <Text color={muted} style={{ fontSize: 11 }}>{props.updated}</Text>
      </Row>
      <Spacer modifiers={[height(5)]} />
      <Box modifiers={[fillMaxWidth(), height(2), background(ink)]}>{null}</Box>
      <Spacer modifiers={[height(4)]} />
      {rows.length === 0 ? (
        <Text color={muted} style={{ fontSize: 13 }}>{props.empty}</Text>
      ) : null}
      <LazyColumn modifiers={[fillMaxSize()]}>
        {rows.map((r) => (
          <Column key={r.id} modifiers={[fillMaxWidth(), openURL(r.url)]}>
            <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
              <Box contentAlignment="center" modifiers={[size(20, 20), background(r.color)]}><Text color={r.ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 13, fontWeight: 'bold' }}>{r.period || '·'}</Text></Box>
              <Spacer modifiers={[width(8)]} />
              <Text color={fg} maxLines={1} style={{ fontFamily: 'sans-serif-condensed', fontSize: 15, fontWeight: 'bold' }}>{r.name.toUpperCase()}</Text>
              <Spacer modifiers={[width(8)]} />
              <Text color={fg} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>{r.grade}</Text>
              {r.trend === 'up' ? <Text color="#15803D" style={{ fontSize: 12 }}> ▲</Text> : null}
              {r.trend === 'down' ? <Text color="#C8102E" style={{ fontSize: 12 }}> ▼</Text> : null}
              {r.missing > 0 ? <Text color="#C8102E" style={{ fontFamily: 'sans-serif-condensed', fontSize: 11, fontWeight: 'bold' }}>{`  ${r.missing} MISSING`}</Text> : null}
            </Row>
            <Spacer modifiers={[height(5)]} />
            <Box modifiers={[fillMaxWidth(), height(1), background(line)]}>{null}</Box>
            <Spacer modifiers={[height(5)]} />
          </Column>
        ))}
      </LazyColumn>
    </Column>
  );
};

export default createWidget<GradesWidgetProps>('GradesWidget', GradesWidget, {
  rows: [],
  accent: '#0039A6', accentDark: '#6E8FD6',
  blurred: false,
  updated: '',
  empty: 'Open Open Grades to sign in',
});
