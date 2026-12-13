// Android home screen grades widget (resizable). Jetpack Compose (Glance) through Expo UI.
// Only Box, Column, Row, Text, Spacer, progress indicators and a few modifiers work in Android widgets.
import { Column, LazyColumn, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { GradesWidgetProps } from '../model';

const GradesWidget = (props: GradesWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const fg = dark ? '#F4F4F5' : '#18181B';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const rows = (props.rows || []).slice(0, 12);

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL('opengrades://')]}>
      <Row modifiers={[fillMaxWidth()]}>
        <Text color={ink} style={{ fontSize: 12, fontWeight: 'bold' }}>GRADES</Text>
        <Spacer modifiers={[width(8)]} />
        <Text color={muted} style={{ fontSize: 11 }}>{props.updated}</Text>
      </Row>
      <Spacer modifiers={[height(6)]} />
      {rows.length === 0 ? (
        <Text color={muted} style={{ fontSize: 13 }}>{props.empty}</Text>
      ) : null}
      <LazyColumn modifiers={[fillMaxSize()]}>
        {rows.map((r) => (
          <Column key={r.id} modifiers={[fillMaxWidth(), openURL(r.url)]}>
            <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
              <Text color={r.color} style={{ fontSize: 13 }}>●</Text>
              <Spacer modifiers={[width(6)]} />
              <Text color={fg} maxLines={1} style={{ fontSize: 14 }}>{r.name}</Text>
              <Spacer modifiers={[width(8)]} />
              <Text color={fg} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>{r.grade}</Text>
              {r.trend === 'up' ? <Text color="#15803D" style={{ fontSize: 12 }}> ▲</Text> : null}
              {r.trend === 'down' ? <Text color="#C8102E" style={{ fontSize: 12 }}> ▼</Text> : null}
              {r.missing > 0 ? <Text color="#C8102E" style={{ fontSize: 11 }}>{`  ${r.missing} missing`}</Text> : null}
            </Row>
            <LinearProgressIndicator progress={r.fraction} color={r.color} trackColor={dark ? '#2A2D34' : '#E5E7EB'} modifiers={[fillMaxWidth(), height(3)]} />
            <Spacer modifiers={[height(6)]} />
          </Column>
        ))}
      </LazyColumn>
    </Column>
  );
};

export default createWidget<GradesWidgetProps>('GradesWidget', GradesWidget, {
  rows: [],
  accent: '#0F766E', accentDark: '#14B8A6',
  blurred: false,
  updated: '',
  empty: 'Open Open Grades to sign in',
});
