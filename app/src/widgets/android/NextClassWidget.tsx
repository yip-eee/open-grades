// Android "Today" widget: the rest of today's classes with start times. Android widgets can't run a
// timeline, so this shows times (always correct) rather than a live countdown; the live countdown is
// the class countdown notification (Live Update).
import { Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { NextClassWidgetProps } from '../model';

const NextClassWidget = (props: NextClassWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0C' : '#F2F0EB';
  const ink = dark ? '#F2F0EB' : '#111111';
  const fg = dark ? '#F4F4F5' : '#18181B';
  const muted = dark ? '#A8A49A' : '#55524C';
  const live = props.state === 'class' || props.state === 'passing' || props.state === 'before';
  const later = (props.upcoming || []).slice(0, 5);

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL(props.url)]}>
      <Text color={ink} style={{ fontSize: 12, fontWeight: 'bold' }}>{live ? props.headline.toUpperCase() : 'SCHEDULE'}</Text>
      <Spacer modifiers={[height(4)]} />
      <Text color={fg} maxLines={2} style={{ fontSize: 18, fontWeight: 'bold' }}>{live ? props.title : props.headline}</Text>
      {live ? (
        <Text color={muted} style={{ fontSize: 13 }}>{props.room ? `${props.timeRange} · Room ${props.room}` : props.timeRange}</Text>
      ) : null}
      {later.length > 0 ? <Spacer modifiers={[height(10)]} /> : null}
      {later.map((u) => (
        <Row key={u.id} modifiers={[fillMaxWidth()]} verticalAlignment="center">
          <Text color={muted} style={{ fontSize: 12 }}>{u.time}</Text>
          <Spacer modifiers={[width(8)]} />
          <Text color={u.color} style={{ fontSize: 12 }}>●</Text>
          <Spacer modifiers={[width(6)]} />
          <Text color={fg} maxLines={1} style={{ fontSize: 13 }}>{u.room ? `${u.title} · ${u.room}` : u.title}</Text>
        </Row>
      ))}
    </Column>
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
  accent: '#0F766E', accentDark: '#14B8A6',
  url: 'opengrades://planner',
});
