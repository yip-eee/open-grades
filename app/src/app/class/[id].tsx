import { useLocalSearchParams } from 'expo-router';
import { Placeholder } from '@/components/Placeholder';

export default function ClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Placeholder title={`Class ${id}`} todo="TODO: assignments by category, weights and grade trend" />;
}
