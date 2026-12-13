// Android recent-grades widget.
import { Column, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { RecentWidgetProps } from '../model';

const RecentWidget = (props: RecentWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#0E0E0C' : '#F2F0EB';
  const ink = dark ? '#F2F0EB' : '#111111';
  const fg = dark ? '#F4F4F5' : '#18181B';
  const muted = dark ? '#A8A49A' : '#55524C';
  const items = (props.items || []).slice(0, 6);

  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14), openURL('opengrades://')]}>
      <Text color={ink} style={{ fontSize: 12, fontWeight: 'bold' }}>RECENTLY GRADED</Text>
      <Spacer modifiers={[height(6)]} />
      {items.length === 0 ? <Text color={muted} style={{ fontSize: 13 }}>{props.empty}</Text> : null}
      <LazyColumn modifiers={[fillMaxSize()]}>
        {items.map((it) => (
          <Column key={it.id} modifiers={[fillMaxWidth(), openURL(it.url)]}>
            <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
              <Text color={it.color} style={{ fontSize: 13 }}>●</Text>
              <Spacer modifiers={[width(6)]} />
              <Text color={fg} maxLines={1} style={{ fontSize: 14 }}>{it.name}</Text>
              <Spacer modifiers={[width(8)]} />
              <Text color={fg} style={{ fontSize: 14, fontWeight: 'bold' }}>{it.percent}</Text>
            </Row>
            <Text color={muted} maxLines={1} style={{ fontSize: 11 }}>{`${it.className} · ${it.score}${it.date ? ` · ${it.date}` : ''}`}</Text>
            <Spacer modifiers={[height(6)]} />
          </Column>
        ))}
      </LazyColumn>
    </Column>
  );
};

export default createWidget<RecentWidgetProps>('RecentWidget', RecentWidget, {
  items: [],
  accent: '#0F766E', accentDark: '#14B8A6',
  blurred: false,
  empty: 'No graded work yet',
});
