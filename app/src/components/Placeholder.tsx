import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';

export function Placeholder({ title, todo }: { title: string; todo: string }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.todo}>{todo}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  title: { fontSize: 22, fontWeight: '600' },
  todo: { fontSize: 14, opacity: 0.6, textAlign: 'center' },
});
