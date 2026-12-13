// Open Grades' typeface: Archivo for everything, Archivo Narrow for class names and other signage-style labels.
// Both are open source (SIL OFL) and bundled with the app, so they work offline. Only the weights we use are loaded.
import type { TextStyle } from 'react-native';

export const FONT_ASSETS = {
  Archivo_400Regular: require('@expo-google-fonts/archivo/400Regular/Archivo_400Regular.ttf'),
  Archivo_500Medium: require('@expo-google-fonts/archivo/500Medium/Archivo_500Medium.ttf'),
  Archivo_600SemiBold: require('@expo-google-fonts/archivo/600SemiBold/Archivo_600SemiBold.ttf'),
  Archivo_700Bold: require('@expo-google-fonts/archivo/700Bold/Archivo_700Bold.ttf'),
  Archivo_800ExtraBold: require('@expo-google-fonts/archivo/800ExtraBold/Archivo_800ExtraBold.ttf'),
  ArchivoNarrow_600SemiBold: require('@expo-google-fonts/archivo-narrow/600SemiBold/ArchivoNarrow_600SemiBold.ttf'),
  ArchivoNarrow_700Bold: require('@expo-google-fonts/archivo-narrow/700Bold/ArchivoNarrow_700Bold.ttf'),
};

type Weight = NonNullable<TextStyle['fontWeight']>;

function weightNumber(w: Weight | undefined): number {
  if (w == null || w === 'normal') return 400;
  if (w === 'bold') return 700;
  const n = Number(w);
  return Number.isFinite(n) ? n : 400;
}

/** The bundled font file for a weight. Custom fonts need the exact file name, not fontWeight, to render on Android. */
export function fontFor(weight: Weight | undefined, narrow = false): string {
  const n = weightNumber(weight);
  if (narrow) return n >= 700 ? 'ArchivoNarrow_700Bold' : 'ArchivoNarrow_600SemiBold';
  if (n >= 800) return 'Archivo_800ExtraBold';
  if (n >= 700) return 'Archivo_700Bold';
  if (n >= 600) return 'Archivo_600SemiBold';
  if (n >= 500) return 'Archivo_500Medium';
  return 'Archivo_400Regular';
}
