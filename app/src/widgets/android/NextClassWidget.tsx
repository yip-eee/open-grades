// Android "Today" widget: the rest of today's classes with start times. Android widgets can't run a
// timeline, so this shows times (always correct) rather than a live countdown; the live countdown is
// the class countdown notification (Live Update).
import { Box, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, size, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { NextClassWidgetProps } from '../model';

const NextClassWidget = (props: NextClassWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const fg = ink;
  const line = dark ? '#3A3A3A' : '#D9D9D9';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const live = props.state === 'class' || props.state === 'passing' || props.state === 'before';
  const later = (props.upcoming || []).slice(0, 5);

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL(props.url)]}>
      <Text color={ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 12, fontWeight: 'bold', letterSpacing: 1.2 }}>{live ? props.headline.toUpperCase() : 'SCHEDULE'}</Text>
      <Spacer modifiers={[height(5)]} />
      <Box modifiers={[fillMaxWidth(), height(2), background(ink)]}>{null}</Box>
      <Spacer modifiers={[height(8)]} />
      <Row verticalAlignment="center">
        {live ? <Box contentAlignment="center" modifiers={[size(24, 24), background(props.color)]}><Text color={props.ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 13, fontWeight: 'bold' }}>{props.period || '·'}</Text></Box> : null}
        {live ? <Spacer modifiers={[width(8)]} /> : null}
        <Text color={fg} maxLines={2} style={{ fontFamily: 'sans-serif-condensed', fontSize: 20, fontWeight: 'bold' }}>{(live ? props.title : props.headline).toUpperCase()}</Text>
      </Row>
      {live ? (
        <Text color={muted} style={{ fontSize: 13 }}>{props.room ? `${props.timeRange} · Room ${props.room}` : props.timeRange}</Text>
      ) : null}
      {later.length > 0 ? <Spacer modifiers={[height(12)]} /> : null}
      {later.map((u) => (
        <Row key={u.id} modifiers={[fillMaxWidth()]} verticalAlignment="center">
          <Box contentAlignment="center" modifiers={[size(18, 18), background(u.color)]}><Text color={u.ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 13, fontWeight: 'bold' }}>{u.period || '·'}</Text></Box>
          <Spacer modifiers={[width(8)]} />
          <Text color={fg} maxLines={1} style={{ fontFamily: 'sans-serif-condensed', fontSize: 14, fontWeight: 'bold' }}>{u.title.toUpperCase()}</Text>
          <Spacer modifiers={[width(8)]} />
          <Text color={ink} style={{ fontSize: 12, fontWeight: 'bold' }}>{u.time}</Text>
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
  accent: '#0039A6', accentDark: '#6E8FD6',
  color: '#0039A6',
  ink: '#FFFFFF',
  url: 'opengrades://planner',
});
