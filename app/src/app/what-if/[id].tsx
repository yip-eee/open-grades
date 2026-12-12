import { useLocalSearchParams } from 'expo-router';
import { Placeholder } from '@/components/Placeholder';

export default function WhatIfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Placeholder title={`What if: ${id}`} todo="TODO: edit scores, add mock assignments, minimum score needed" />;
}
