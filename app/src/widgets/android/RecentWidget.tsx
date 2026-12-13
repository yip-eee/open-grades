// Android recent-grades widget.
import { Box, Column, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, size, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { RecentWidgetProps } from '../model';

const RecentWidget = (props: RecentWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0E' : '#FFFFFF';
  const ink = dark ? '#F4F4F4' : '#111111';
  const fg = ink;
  const line = dark ? '#3A3A3A' : '#D9D9D9';
  const muted = dark ? '#A3A3A3' : '#5C5C5C';
  const items = (props.items || []).slice(0, 6);

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL('opengrades://')]}>
      <Text color={ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 12, fontWeight: 'bold', letterSpacing: 1.2 }}>RECENTLY GRADED</Text>
      <Spacer modifiers={[height(5)]} />
      <Box modifiers={[fillMaxWidth(), height(2), background(ink)]}>{null}</Box>
      <Spacer modifiers={[height(4)]} />
      {items.length === 0 ? <Text color={muted} style={{ fontSize: 13 }}>{props.empty}</Text> : null}
      <LazyColumn modifiers={[fillMaxSize()]}>
        {items.map((it) => (
          <Column key={it.id} modifiers={[fillMaxWidth(), openURL(it.url)]}>
            <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
              <Box contentAlignment="center" modifiers={[size(20, 20), background(it.color)]}><Text color={it.ink} style={{ fontFamily: 'sans-serif-condensed', fontSize: 13, fontWeight: 'bold' }}>{it.period || '·'}</Text></Box>
              <Spacer modifiers={[width(6)]} />
              <Text color={fg} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>{it.name}</Text>
              <Spacer modifiers={[width(8)]} />
              <Text color={fg} style={{ fontSize: 14, fontWeight: 'bold' }}>{it.percent}</Text>
            </Row>
            <Text color={muted} maxLines={1} style={{ fontFamily: 'sans-serif-condensed', fontSize: 11, fontWeight: 'bold' }}>{`${it.className.toUpperCase()} · ${it.score}${it.date ? ` · ${it.date.toUpperCase()}` : ''}`}</Text>
            <Spacer modifiers={[height(5)]} />
            <Box modifiers={[fillMaxWidth(), height(1), background(line)]}>{null}</Box>
            <Spacer modifiers={[height(5)]} />
          </Column>
        ))}
      </LazyColumn>
    </Column>
  );
};

export default createWidget<RecentWidgetProps>('RecentWidget', RecentWidget, {
  items: [],
  accent: '#0039A6', accentDark: '#6E8FD6',
  blurred: false,
  empty: 'No graded work yet',
});
